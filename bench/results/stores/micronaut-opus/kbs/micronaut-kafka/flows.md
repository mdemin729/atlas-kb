---
title: Runtime flows
summary: Sequence diagrams for listener startup, the per-record consume/commit loop, blocking retry vs retry-topic/DLQ error handling, a @KafkaClient send, and Kafka Streams startup.
order: 70
sources:
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/KafkaConsumerProcessor.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/ConsumerState.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/ConsumerStateSingle.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/intercept/KafkaClientIntroductionAdvice.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/KafkaStreamsFactory.java
---

# Runtime flows

## 1. Listener startup

```mermaid
sequenceDiagram
    participant ctx as Micronaut BeanContext
    participant proc as KafkaConsumerProcessor
    participant cfg as KafkaConsumerConfiguration
    participant serde as SerdeRegistry
    participant cf as DefaultConsumerFactory
    participant exec as message-consumer executor
    ctx->>proc: process(beanDefinition, @Topic method)
    proc->>cfg: find bean named by listener id or groupId
    proc->>proc: build Properties (group.id, client.id, auto commit)
    proc->>serde: pickDeserializer(key and body types)
    loop for each of threads
        proc->>cf: createBean(Consumer, config)
        cf-->>proc: KafkaConsumer
        proc->>proc: subscribe(topics or pattern, rebalance listener)
        proc->>ctx: publish KafkaConsumerSubscribedEvent
        proc->>exec: submit ConsumerState.threadPollLoop
    end
```

The processor decides the group id, client id and deserializers once per listener. It then creates one consumer and one poll-loop task per thread. Configuration mistakes, such as no topics, an invalid regex or invalid retry-topic settings, raise `MessagingSystemException` during startup. Details: [Kafka listeners](components/kafka-listener.md#startup-from-annotation-to-consumer-thread).

## 2. Consuming a record (happy path)

```mermaid
sequenceDiagram
    participant cs as ConsumerStateSingle
    participant kc as KafkaConsumer
    participant ic as ConsumerRecordInterceptor
    participant bean as Listener bean
    participant pr as ProducerRegistry
    loop until shutdown requested
        cs->>kc: pause or resume requested partitions
        cs->>kc: poll(pollTimeout)
        kc-->>cs: ConsumerRecords
        cs->>ic: intercept(record)
        ic-->>cs: record or null to skip
        cs->>bean: invoke bound method in KafkaCustomScope
        bean-->>cs: result or Publisher
        opt method has SendTo
            cs->>pr: getProducer then send to each SendTo topic
        end
        opt SYNC_PER_RECORD or ASYNC_PER_RECORD
            cs->>kc: commit current offsets
        end
        opt SYNC or ASYNC
            cs->>kc: commitSync or commitAsync after the batch
        end
    end
```

With `OffsetStrategy.AUTO` (the default), Kafka's own `enable.auto.commit` handles commits. With `SEND_TO_TRANSACTION`, the `@SendTo` output and the consumer offsets are committed in one producer transaction.

## 3. Handling a processing failure

```mermaid
sequenceDiagram
    participant cs as ConsumerStateSingle
    participant kc as KafkaConsumer
    participant sched as TaskScheduler
    participant prod as Producer
    participant eh as KafkaListenerExceptionHandler
    cs->>cs: listener throws
    alt RETRY_TOPIC_ON_ERROR and suffixes remain
        cs->>prod: send to topic plus suffix with retry headers
        cs->>cs: continue with next record
    else blocking retry strategy and attempts remain
        cs->>kc: seek(partition, failed offset)
        cs->>kc: pause(partition)
        cs->>sched: schedule resume after retry delay
    else stopOnExhaustedRetry
        cs->>kc: seek back and keep partition paused
        cs->>eh: handle(KafkaListenerException)
    else give up on record
        opt LOG_AND_RESUME or retry topics exhausted, and dlq set
            cs->>prod: send to dlq with failure headers, wait up to 5s
        end
        cs->>eh: handle(KafkaListenerException)
    end
```

Retries never sleep on the poll thread. The partition is paused and the loop keeps polling, so heartbeats continue and other partitions keep flowing. When a retry-topic record is read before its `micronaut-kafka-retry-due-timestamp`, the consumer seeks back to it and pauses the partition until that time.

## 4. Sending with a @KafkaClient

```mermaid
sequenceDiagram
    participant caller as Application code
    participant adv as KafkaClientIntroductionAdvice
    participant ctx as BeanContext
    participant prod as Producer
    caller->>adv: call interface method
    alt first call for this method
        adv->>adv: analyse arguments (body, key, topic, headers)
        adv->>ctx: resolve kafka.producers id config
        adv->>ctx: createBean(Producer, config with serializers)
    end
    alt transactional
        adv->>prod: beginTransaction
    end
    adv->>prod: send(ProducerRecord)
    prod-->>adv: Future of RecordMetadata
    alt transactional
        adv->>prod: commitTransaction or abortTransaction on error
    end
    adv-->>caller: converted result, CompletableFuture or Publisher
```

## 5. Kafka Streams startup

```mermaid
sequenceDiagram
    participant ctx as BeanContext
    participant ksf as KafkaStreamsFactory
    participant uf as User stream factory
    participant ks as KafkaStreams
    ctx->>ksf: streamsBuilder for each kafka.streams config
    ctx->>ksf: kafkaStreams for each ConfiguredStreamBuilder at startup
    ksf->>uf: resolve KStream, KTable and GlobalKTable beans
    uf-->>ksf: topology defined on builder
    ksf->>ksf: build Topology, disable bean if empty
    ksf->>ctx: publish BeforeKafkaStreamStart
    ksf->>ks: start
    ksf->>ctx: publish AfterKafkaStreamsStart
```

Steps that publish events and start the stream are skipped when `start-kafka-streams=false`. At shutdown, `shutdownGracefully` closes every stream, waiting at most the configured close timeout for each. Details: [Kafka Streams](components/kafka-streams.md).
