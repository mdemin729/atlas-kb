---
title: Kafka listeners (consumer side)
summary: How @KafkaListener/@Topic beans become Kafka consumers - KafkaConsumerProcessor, the ConsumerState poll loop, offset strategies, error strategies, retry topics, DLQ, interceptors, seek and pause/resume.
order: 30
sources:
  - kafka/src/main/java/io/micronaut/configuration/kafka/annotation/KafkaListener.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/annotation/ErrorStrategy.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/annotation/ErrorStrategyValue.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/KafkaConsumerProcessor.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/ConsumerState.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/ConsumerStateSingle.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/NonBlockingRetryTopics.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/KafkaConsumerGroupManager.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/ConsumerRecordInterceptor.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/executor/ConsumerExecutorServiceConfig.java
---

# Kafka listeners (consumer side)

The consumer half of `micronaut-kafka` turns application beans annotated with `@KafkaListener` (class level) and `@Topic` (method or class level) into polling Kafka consumers. The runtime lives in `kafka/src/main/java/io/micronaut/configuration/kafka/processor/`.

## Public surface

| Type | Purpose |
|---|---|
| `@KafkaListener` | Group id (`value`/`groupId`), `id` (config key under `kafka.consumers.*`), `clientId`, `uniqueGroupId`, `uniqueGroupIdDeleteOnShutdown`, `offsetStrategy`, `offsetReset`, `isolation`, `errorStrategy`, `threads`/`threadsValue`, `consumerCreationStrategy`, `pollTimeout` (default `100ms`), `sessionTimeout`, `heartbeatInterval`, `redelivery`, `batch`, `properties`, `autoStartup`, `producerClientId`, `producerTransactionalId` |
| `@Topic` / `@Topics` | Topic names, or `patterns` (regular expressions) |
| `@ErrorStrategy` | `value` (`ErrorStrategyValue`), `retryDelay` (default `1s`), `retryCount`, `handleAllExceptions`, `stopOnExhaustedRetry`, `dlq`, `retryTopicSuffixes`, `retryTopicDelays`, `exceptionTypes` |
| `OffsetStrategy` | `AUTO`, `DISABLED`, `SYNC`, `ASYNC`, `SYNC_PER_RECORD`, `ASYNC_PER_RECORD`, `SEND_TO_TRANSACTION` |
| `OffsetReset` | `EARLIEST`, `LATEST` (default) |
| `ConsumerCreationStrategy` | `PER_TOPIC` (default): one consumer per `@Topic` method. `PER_CLASS`: one consumer for all `@Topic` methods of the bean |
| `ConsumerRegistry` | Look up consumers by client id: `getConsumer`, `getConsumerIds`, `getConsumerSubscription`, `getConsumerAssignment`, `pause`, `resume`, `isPaused` |
| `ConsumerAware`, `ConsumerSeekAware`, `ConsumerRebalanceListener` | Callbacks that a listener bean can implement |
| `KafkaSeekOperations`, `KafkaAcknowledgement`, `Consumer` | Listener method arguments for deferred seeks, manual commits and raw consumer access |
| `ConsumerRecordInterceptor<K,V>` | Ordered interceptor run before argument binding. It may wrap the record or return `null` to skip it. It must keep the record's topic, partition and offset unchanged (`KafkaConsumerProcessor.validateCoordinates`) |
| `KafkaListenerExceptionHandler` | Global handler (`DefaultKafkaListenerExceptionHandler`), or implemented by the listener bean itself |
| `ConditionalRetryBehaviourHandler` | Decides `RETRY` or skip for the conditional error strategies |
| `@SendTo` (from micronaut-messaging) | Forwards the method's return value to other topics |
| Events | `KafkaConsumerSubscribedEvent`, `KafkaConsumerStartedPollingEvent` |

## Startup: from annotation to consumer thread

`KafkaConsumerProcessor` (`kafka/src/main/java/io/micronaut/configuration/kafka/processor/KafkaConsumerProcessor.java:125`) is a singleton `ExecutableMethodProcessor<Topic>`. Its constructor eagerly creates every singleton `@KafkaListener` bean, so a broken listener fails at startup. For each `@Topic` method, `process(...)` (`:311`) then does the following:

1. **Consumer creation strategy.** With `PER_CLASS`, all `@Topic` methods of the bean share one consumer, and the bean is processed only once.
2. **Group id, config id and client id:**
   - group id: `groupId` annotation value, else `id`, else the application name, else the bean class name.
   - config id: `id`, else `groupId`, else the same default. It selects the `kafka.consumers.<id>` configuration bean, also trying the hyphenated form.
   - client id: `clientId`, else `<application-name>-<hyphenated-bean-name>`.
3. **Consumer `Properties`** (`createConsumerProperties`):
   - `enable.auto.commit` is set to `true` only for `OffsetStrategy.AUTO`.
   - `auto.offset.reset=earliest` is set when `offsetReset = EARLIEST`.
   - Heartbeat interval, session timeout, isolation level and the annotation's `properties` are added.
   - `uniqueGroupId` appends `_<UUID>` to the group id.
4. **Deserializers.** Unless they are configured explicitly, deserializers are picked from the `SerdeRegistry`:
   - The key type comes from the `@KafkaKey` argument or from `ConsumerRecord<K,…>`.
   - The value type comes from the body argument.
   - The defaults are `ByteArrayDeserializer` for keys and `StringDeserializer` for values.
   - When one consumer serves several methods (`PER_CLASS`), a `TopicAwareDeserializer` routes by topic through a `TopicRouter`.
5. **Retry topics.** `NonBlockingRetryTopics.create` validates the `RETRY_TOPIC_ON_ERROR` settings (see below).
6. **Consumer threads.** `submitConsumerThreads` (`:709`) runs once per configured thread:
   - It creates a `Consumer` via `beanContext.createBean(Consumer.class, config)`, which goes through `DefaultConsumerFactory`.
   - It injects the consumer into `ConsumerAware` beans and subscribes to topic names, or to one combined regex when patterns are present.
   - If the bean is `ConsumerSeekAware` or a `ConsumerRebalanceListener`, that rebalance listener is passed to `subscribe`.
   - It publishes `KafkaConsumerSubscribedEvent` and wraps the consumer in `ConsumerStateSingle` or `ConsumerStateBatch`.
   - It registers the state under its client id, and with `KafkaConsumerGroupManager` when the unique group should be deleted on shutdown.
   - Finally it submits `threadPollLoop` to the `TaskExecutors.MESSAGE_CONSUMER` executor.

When threads > 1, or the client id is already taken, the client id gets a numeric suffix (`clientId-N`).

## The poll loop (`ConsumerState`)

`ConsumerState.threadPollLoop` (`kafka/src/main/java/io/micronaut/configuration/kafka/processor/ConsumerState.java:243`):

1. If `autoStartup=false`, it waits on a startup latch until `ConsumerRegistry.resume(...)` is called.
2. It loops until shutdown is requested:
   - refresh the partition assignments and report revoked partitions,
   - apply pause requests,
   - `poll(pollTimeout)`,
   - publish `KafkaConsumerStartedPollingEvent` once,
   - resume partitions that are no longer requested paused,
   - process the records,
   - commit offsets according to `OffsetStrategy` (`SYNC` → `commitSync`, `ASYNC` → `commitAsync`; the per-record strategies commit inside `ConsumerStateSingle`).
3. On `WakeupException` it does one final `commitSync`, unless the last batch failed or offsets are `DISABLED`, and then closes the consumer.

Processing a single record (`ConsumerStateSingle.processRecord`):

1. Run the interceptors.
2. Bind arguments with `ConsumerRecordBinderRegistry`, including `KafkaAcknowledgement`, `KafkaSeekOperations` and `Consumer`.
3. Invoke the method inside `KafkaCustomScope`, when that scope exists.
4. If the method returns a value or a `Publisher`, forward it to the `@SendTo` topics (`handleResultFlux`). With `SEND_TO_TRANSACTION`, the forwarding runs in a producer transaction that also commits the consumer offsets (`sendOffsetsToTransaction`).
5. Run the deferred seek operations.

**Deserialization errors.** A `RecordDeserializationException` thrown during `poll` is handled by seeking past the bad record. The error strategy then still runs on a synthesized record (`ConsumerStateSingle.pollRecords`).

**Consumers without pause support.** If the `Consumer` throws when asked for its paused partitions (for example OKafka), `detectPauseSupport` marks it as unable to pause. The loop then stops polling entirely while any partition is "paused" (`holdWhilePaused`). The same code path handles `wakeup()` failing.

## Error strategies

`ConsumerStateSingle.resolveWithErrorStrategy` (`:272`) implements the decision:

| `ErrorStrategyValue` | Behaviour |
|---|---|
| `NONE` (default, deprecated) | Calls the exception handler. The rest of the current poll's records are skipped (legacy behaviour, issue #372) |
| `RESUME_AT_NEXT_RECORD` | Calls the handler and continues with the next record |
| `LOG_AND_RESUME_AT_NEXT_RECORD` | Publishes to the `dlq` topic if set, calls the handler, continues |
| `RETRY_ON_ERROR` | Seeks back to the failed offset and pauses the partition for `retryDelay`, up to `retryCount` attempts |
| `RETRY_EXPONENTIALLY_ON_ERROR` | Same as `RETRY_ON_ERROR`, but the delay is `retryDelay * 2^(attempt-1)` (`ErrorStrategyValue.computeRetryDelay`) |
| `RETRY_CONDITIONALLY_ON_ERROR` / `RETRY_CONDITIONALLY_EXPONENTIALLY_ON_ERROR` | Retry only if `ConditionalRetryBehaviourHandler` says `RETRY`, or if the exception class is listed in `exceptionTypes` |
| `RETRY_TOPIC_ON_ERROR` | Non-blocking retry: re-publishes the record to `<topic><suffix[i]>` and continues on the original topic. When the suffixes run out, the record goes to the DLQ (if set) and the handler is called |

Notes:

- For the blocking retry strategies, `exceptionTypes` restricts which exception classes are retried. The class must match exactly; subclasses do not count.
- With `stopOnExhaustedRetry=true`, once retries are exhausted the consumer seeks back to the failed record and keeps the partition paused until it is resumed through `ConsumerRegistry`.
- With `handleAllExceptions=true`, the handler is called on every failed attempt, not only on the last.
- Retry delays never block the poll thread. The partition is paused, and resuming it is scheduled on the `TaskExecutors.SCHEDULED` executor (`ConsumerState.delayRetry`).

### Non-blocking retry topics

`NonBlockingRetryTopics` (`kafka/src/main/java/io/micronaut/configuration/kafka/processor/NonBlockingRetryTopics.java`) enforces these rules at startup:

- not allowed for batch listeners,
- needs explicit topic names (no patterns),
- needs at least one suffix,
- needs exactly as many positive `retryTopicDelays` as suffixes,
- a topic cannot be both an original topic and a retry topic.

The consumer subscribes to the original topics plus every `<topic><suffix>` topic. A retry record carries these headers:

- `micronaut-kafka-retry-attempt`,
- `micronaut-kafka-retry-due-timestamp`,
- the standard failure headers.

When the consumer reads a retry record before its due time, it seeks back to it and pauses the partition until that time (`ConsumerState.retryTopicNotDue`). If publishing to the retry topic fails, the consumer seeks back to the original record and tries again after 1 s.

### Dead-letter topic and failure headers

`ConsumerState.publishConsumerRecordToDlq` sends the original key and value, keeping the original timestamp, to the `dlq` topic. It waits at most 5 s for the send and adds these headers:

- `micronaut-kafka-exception-class`
- `micronaut-kafka-exception-message`
- `micronaut-kafka-original-topic`
- `micronaut-kafka-original-partition`
- `micronaut-kafka-original-offset`

For records that came from a retry topic, the "original" headers keep the values of the first failure. DLQ publishing happens only for `LOG_AND_RESUME_AT_NEXT_RECORD` and `RETRY_TOPIC_ON_ERROR`.

### Reactive redelivery

When a reactive listener's `@SendTo` publish fails and `redelivery=true`, the consumed record is sent back to its own topic and partition (`ConsumerState.redeliver`).

## Shutdown

- `KafkaConsumerProcessor` implements `GracefulShutdownCapable`. `shutdownGracefully()` requests shutdown on every `ConsumerState`, wakes the consumers, and completes once all poll loops have exited.
- `close()` (`@PreDestroy`) waits up to 30 s per consumer (`CLOSE_TIMEOUT`).
- `KafkaConsumerGroupManager` (requires an `Admin` bean) listens for `ApplicationShutdownEvent`. It closes the consumers that were registered with `uniqueGroupIdDeleteOnShutdown` and calls `Admin.deleteConsumerGroups`.

## Threading

`ConsumerExecutorServiceConfig` defines the `message-consumer` executor (`TaskExecutors.MESSAGE_CONSUMER`) as `ExecutorType.SCHEDULED` with 75 threads. It applies only when the application does not configure `micronaut.executors.consumer` (`ExecutorConfiguration.PREFIX_CONSUMER`). Each consumer thread holds one executor thread for as long as the application runs, so more than 75 listener threads in total need a larger executor.

## Related pages

- [Kafka clients](kafka-client.md): the `ProducerRegistry` that `@SendTo`, DLQ and retry publishing use.
- [Runtime flows](../flows.md): sequence diagrams for consume, retry and DLQ.
