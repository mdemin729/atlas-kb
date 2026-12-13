---
title: Consumers (@KafkaListener)
summary: How @KafkaListener methods become polling Kafka consumers - KafkaConsumerProcessor, consumer ids, offset and error strategies, retry topics, seek, pause and resume.
order: 20
sources:
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/KafkaConsumerProcessor.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/NonBlockingRetryTopics.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/annotation/ErrorStrategyValue.java
---

# Consumers (@KafkaListener)

## Responsibility

`KafkaConsumerProcessor` (`kafka/src/main/java/io/micronaut/configuration/kafka/processor/KafkaConsumerProcessor.java:125`) is a package-private `@Singleton` that implements `ExecutableMethodProcessor<Topic>`, `ConsumerRegistry` and `GracefulShutdownCapable`. It is only active when a `KafkaDefaultConfiguration` bean exists, which requires a `kafka` property to be set.

## How a listener becomes a consumer

1. `process(...)` runs for each executable method annotated with `@Topic` inside a `@KafkaListener` bean. Methods without `@KafkaListener` are ignored.
2. `consumerCreationStrategy` is read. `PER_TOPIC` is the default; with `PER_CLASS` the bean type is registered once and all its listener methods share one consumer.
3. Group id, client id and config id are resolved. The `groupId` annotation value wins, then the listener `id`, then the application name, then the bean class name. A client id defaults to `<app-name>-<hyphenated class name>`.
4. A `DefaultKafkaConsumerConfiguration` is built from the named `kafka.consumers.<configId>` defaults, and then `Properties` are assembled (`createConsumerProperties`).
5. `uniqueGroupId` appends `_<random UUID>` to the group id. With `uniqueGroupIdDeleteOnShutdown` the group is flagged for deletion on shutdown.
6. `NonBlockingRetryTopics.create` is evaluated, and deserializers are configured from the method signature through `SerdeRegistry`. Default deserializers are `ByteArrayDeserializer` for keys and `StringDeserializer` for values.
7. `submitConsumerThreads` starts consumer loops on the executor named `TaskExecutors.MESSAGE_CONSUMER`. Each loop is a `ConsumerState` (`ConsumerStateSingle` or `ConsumerStateBatch` for `batch = true`).

Singleton `@KafkaListener` beans are instantiated eagerly in the processor constructor, and any failure is wrapped in a `MessagingSystemException`.

## Argument binding

Method arguments are bound by `ConsumerRecordBinderRegistry` (package `bind`): body, `@KafkaKey`, `@KafkaPartition`, headers (`@MessageHeader`, `Headers`), `KafkaMessage`, `Consumer`, `KafkaSeeker` and others. Batch listeners use `BatchConsumerRecordsBinderRegistry`.

## Offset and error handling

- `OffsetStrategy` and `OffsetReset` come from `@KafkaListener`; `AUTO` is the default strategy.
- `ErrorStrategyValue` (`kafka/src/main/java/io/micronaut/configuration/kafka/annotation/ErrorStrategyValue.java:32`) values:

| Value | Behaviour |
|---|---|
| `RETRY_ON_ERROR` | Stop and re-consume the same record indefinitely |
| `RETRY_EXPONENTIALLY_ON_ERROR` | Same, with exponential back-off `n * 2^(k-1)` |
| `RESUME_AT_NEXT_RECORD` | Ignore the error, go to the next offset |
| `LOG_AND_RESUME_AT_NEXT_RECORD` | Publish to the dead letter topic, call the exception handler, resume |
| `RETRY_TOPIC_ON_ERROR` | Publish to retry topics and retry after a delay (since 6.0.0) |
| `RETRY_CONDITIONALLY_ON_ERROR` / `..._EXPONENTIALLY_...` | Retry or skip as decided by `ConditionalRetryBehaviourHandler` |
| `NONE` | Deprecated; skips the rest of the current poll's records after an error |

The exception handler (`KafkaListenerExceptionHandler`, default `DefaultKafkaListenerExceptionHandler`) runs after the strategy.

### Retry topics

`NonBlockingRetryTopics` (`kafka/src/main/java/io/micronaut/configuration/kafka/processor/NonBlockingRetryTopics.java:46`) maps each original topic to `topic + suffix` retry topics using `retryTopicSuffixes` and `retryTopicDelays`. The two lists must have the same length and every delay must be positive. Constraints, all enforced with `MessagingSystemException` at startup:

- not supported for `batch` listeners;
- only direct topic names, not `@Topic` patterns;
- a topic cannot be both an original and a retry topic.

The listener subscribes to the original topics and all derived retry topics. Whether the retry topics are created automatically is not determined from the files read; see `KafkaNewTopics` and the `kafka.admin` settings.

## Runtime control

`ConsumerRegistry` exposes `getConsumer(id)`, `getConsumerIds()`, `getConsumerSubscription`, `getConsumerAssignment`, `pause`/`resume`/`isPaused` (per id or per `TopicPartition`). Listeners can also implement `ConsumerAware`, `ConsumerSeekAware` or `KafkaConsumerProcessingObserver`, or take a `KafkaSeeker` (package `seek`) to reposition offsets. Events `KafkaConsumerSubscribedEvent` and `KafkaConsumerStartedPollingEvent` are published through `ApplicationEventPublisher`.

## Shutdown

`shutdownGracefully()` requests shutdown on all `ConsumerState`s, wakes them, and completes when each shutdown future finishes. `reportActiveTasks()` returns the number of active consumers. `close()` is `@PreDestroy`.

## Related

[Producers](producers.md), [Flows](../flows.md), [Observability and admin](observability.md).
