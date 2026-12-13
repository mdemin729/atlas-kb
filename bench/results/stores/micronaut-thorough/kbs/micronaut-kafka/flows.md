---
title: Runtime flows
summary: Sequence diagrams for startup listener registration, consuming a record with retry-topic error handling, producing via a @KafkaClient interface, and Kafka Streams startup.
order: 60
sources:
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/KafkaConsumerProcessor.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/intercept/KafkaClientIntroductionAdvice.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/KafkaStreamsFactory.java
---

# Runtime flows

## Listener startup

```mermaid
sequenceDiagram
    participant ctx as Micronaut BeanContext
    participant proc as KafkaConsumerProcessor
    participant cfg as Consumer configuration
    participant exec as MESSAGE_CONSUMER executor
    participant broker as Kafka broker
    ctx->>proc: process(beanDefinition, method) for each @Topic method
    proc->>cfg: resolve group id, client id, kafka.consumers.name defaults
    proc->>proc: configure deserializers from SerdeRegistry
    proc->>exec: submit ConsumerState loop
    exec->>broker: subscribe to topics or patterns
    exec->>ctx: publish KafkaConsumerSubscribedEvent
    exec->>broker: poll
    exec->>ctx: publish KafkaConsumerStartedPollingEvent
```

## Consuming a record with a retry topic strategy

```mermaid
sequenceDiagram
    participant broker as Kafka broker
    participant state as ConsumerState
    participant method as Listener method
    participant retry as Retry topic producer
    broker->>state: poll returns records
    state->>method: bind arguments and invoke
    alt listener throws
        state->>retry: publish record to topic plus first suffix
        state->>state: KafkaListenerExceptionHandler runs after the strategy
    else success
        state->>broker: commit offset per OffsetStrategy
    end
```

Retry topics are consumed by the same listener after the configured delay. When the last retry topic is exhausted, the record goes to the dead letter topic if one is configured (`ErrorStrategyValue.RETRY_TOPIC_ON_ERROR`). The delay mechanism itself (pause and resume) was not traced.

## Producing through @KafkaClient

```mermaid
sequenceDiagram
    participant app as Application code
    participant advice as KafkaClientIntroductionAdvice
    participant serde as SerdeRegistry
    participant prod as KafkaProducer
    participant broker as Kafka broker
    app->>advice: call interface method
    advice->>advice: getProducer(context) from producerMap
    advice->>serde: serializers for key and value types
    advice->>prod: send(ProducerRecord)
    prod->>broker: produce
    broker-->>prod: RecordMetadata
    prod-->>advice: Future result
    advice-->>app: RecordMetadata, CompletableFuture or Flux
```

## Kafka Streams startup

1. `@EachBean` creates a `ConfiguredStreamBuilder` for each `kafka.streams.<name>`.
2. User factory methods contribute `KStream`, `KTable` and `GlobalKTable` beans.
3. `KafkaStreamsFactory.kafkaStreams` builds the topology, and skips the stream if the topology is empty.
4. `BeforeKafkaStreamStart` is published, `start()` is called, then `AfterKafkaStreamsStart` is published.

See [Kafka Streams module](components/kafka-streams.md).
