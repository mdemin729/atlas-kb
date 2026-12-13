---
title: Glossary
summary: Definitions of micronaut-kafka-specific terms - listener id vs group id, consumer creation strategy, offset and error strategies, retry topics, DLQ headers, KafkaScope, ConfiguredStreamBuilder and more.
order: 90
sources:
  - kafka/src/main/java/io/micronaut/configuration/kafka/annotation/KafkaListener.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/annotation/ErrorStrategyValue.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/ConsumerState.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/scope/KafkaCustomScope.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/ConfiguredStreamBuilder.java
---

# Glossary

| Term | Meaning |
|---|---|
| **Listener** | A bean annotated with `@KafkaListener` whose `@Topic` methods receive records. Each listener thread is backed by its own `KafkaConsumer` |
| **Client** | An interface or abstract class annotated with `@KafkaClient`, implemented at runtime by `KafkaClientIntroductionAdvice` |
| **Group id** | Kafka `group.id`. From `@KafkaListener(value/groupId)`, else `id`, else `micronaut.application.name`, else the bean class name |
| **Listener id** (`@KafkaListener(id)`) | Selects the `kafka.consumers.<id>` configuration block. If absent, the group id is used for that lookup |
| **Client id** | Kafka `client.id`, also the key in `ConsumerRegistry`. Defaults to `<app-name>-<bean-name>`. Gets a `-N` suffix for multiple threads or duplicates |
| **Unique group id** | `uniqueGroupId=true` appends `_<UUID>` so that every instance is alone in its own group (broadcast semantics). `uniqueGroupIdDeleteOnShutdown` removes that group through `Admin` at shutdown |
| **Consumer creation strategy** | `PER_TOPIC`: one consumer per `@Topic` method. `PER_CLASS`: one consumer for all of a bean's `@Topic` methods, with deserializers routed by topic (`TopicAwareDeserializer`) |
| **Offset strategy** | When offsets are committed: `AUTO` (Kafka auto-commit), `DISABLED`, `SYNC`/`ASYNC` (after each poll batch), `SYNC_PER_RECORD`/`ASYNC_PER_RECORD`, `SEND_TO_TRANSACTION` (committed inside the `@SendTo` producer transaction) |
| **Error strategy** | What happens when a listener throws. See `ErrorStrategyValue` and [Kafka listeners](components/kafka-listener.md#error-strategies) |
| **Blocking retry** | `RETRY_*_ON_ERROR`: seek back to the failed record and pause its partition for the retry delay. Records behind it in the partition wait |
| **Retry topics / non-blocking retry** | `RETRY_TOPIC_ON_ERROR`: failed records are re-published to `<topic><suffix>` topics with per-suffix delays, so the original partition keeps flowing |
| **DLQ** | Dead-letter topic set with `@ErrorStrategy(dlq=…)`. It receives the failed record with the `micronaut-kafka-*` failure headers |
| **Failure headers** | `micronaut-kafka-exception-class`, `-exception-message`, `-original-topic`, `-original-partition`, `-original-offset`, plus for retry topics `-retry-attempt` and `-retry-due-timestamp` |
| **Conditional retry** | `RETRY_CONDITIONALLY_*`: a `ConditionalRetryBehaviourHandler`, either the listener bean itself or a global bean, decides between retrying and skipping |
| **stopOnExhaustedRetry** | After the last retry the partition stays paused at the failed record until `ConsumerRegistry.resume` is called |
| **Redelivery** | `@KafkaListener(redelivery=true)`: when a reactive listener's result cannot be published, the original record is sent back to its own topic |
| **ConsumerState** | Internal per-consumer object that runs the poll loop. It has two subclasses: `ConsumerStateSingle` (record-at-a-time) and `ConsumerStateBatch` (`batch=true`) |
| **ConsumerRecordInterceptor** | A hook that runs before argument binding. It may wrap or skip a record but must keep its topic, partition and offset |
| **KafkaScope / KafkaCustomScope** | A custom bean scope (`@KafkaScope`): one bean instance per listener invocation, kept in a thread-local stack |
| **Seek operations** | `KafkaSeekOperations` passed to a listener method. Seeks requested through it are deferred until the record has been processed and then applied by `KafkaSeeker` |
| **Serde registry** | `SerdeRegistry` / `CompositeSerdeRegistry`: maps Java types to Kafka `Serde`s. Kafka built-ins are tried first, then JSON (`JsonObjectSerde`) |
| **ConfiguredStreamBuilder** | A Kafka Streams `StreamsBuilder` subclass that carries one `kafka.streams.<name>` configuration. User factories define topologies on it |
| **InteractiveQueryService** | A helper that finds a queryable state store across all running `KafkaStreams` |
| **Restricted health check** | `kafka.health.restricted=true`: a connectivity-only health check that needs no cluster admin permissions |
| **OKafka** | Oracle's Kafka-compatible client backed by Oracle Database. It is tested in `tests/okafka`; its lack of `wakeup`/`pause` support shaped parts of `ConsumerState` |
