---
title: Kafka clients (producer side)
summary: How @KafkaClient interfaces are implemented by KafkaClientIntroductionAdvice, how producers are configured, cached and made transactional, and how KafkaProducerFactory/ProducerRegistry supply raw producers.
order: 40
sources:
  - kafka/src/main/java/io/micronaut/configuration/kafka/annotation/KafkaClient.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/intercept/KafkaClientIntroductionAdvice.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/KafkaProducerFactory.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/DefaultProducerFactory.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/RecoveringTransactionalProducer.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/KafkaMessage.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/config/KafkaProducerConfiguration.java
---

# Kafka clients (producer side)

The producer half of `micronaut-kafka` lets an application declare an interface or abstract class annotated with `@KafkaClient`. At compile time Micronaut generates an implementation whose methods are routed to `KafkaClientIntroductionAdvice` (`kafka/src/main/java/io/micronaut/configuration/kafka/intercept/KafkaClientIntroductionAdvice.java:107`). Applications can also inject a raw `Producer<K,V>`, or use `ProducerRegistry`.

## Public surface

| Element | Meaning |
|---|---|
| `@KafkaClient` (`value`/`id`) | Client id. It selects the `kafka.producers.<id>` configuration (the hyphenated form is also tried) and becomes `client.id` |
| `transactionalId` | Enables transactions: `initTransactions` once, then begin/commit/abort around each call |
| `maxBlock` | Sets `max.block.ms` and bounds synchronous `send().get(...)` |
| `timestamp` | Adds `System.currentTimeMillis()` as the record timestamp |
| `batch` | Sends each element of an array or `Iterable` body as its own record, instead of one serialized list |
| `acks` | `KafkaClient.Acknowledge.NONE` (0), `ONE` (1), `ALL` (-1 → `"all"`) |
| `executor` | Named executor for `CompletableFuture` and `Publisher` methods. The default is the configured producer executor, else `TaskExecutors.BLOCKING` for async return types |
| `properties` | Extra producer properties |
| Parameter annotations | `@Topic` (dynamic topic), `@KafkaKey`, `@KafkaPartition`, `@KafkaPartitionKey`, `@KafkaTimestamp`, `@MessageHeader`, `@MessageBody`. Parameters of type `Headers`, `RecordHeaders` or `Collection<Header>` are added as headers |
| `KafkaMessage<K,V>` | Envelope (topic, key, body, partition, timestamp, headers) that a client method or a `@SendTo` listener can return or pass |
| `ProducerRegistry` / `TransactionalProducerRegistry` | Implemented by `KafkaProducerFactory`. They give out cached producers by id and key/value types. The consumer runtime uses them for `@SendTo`, DLQ, retry topics and redelivery |
| `ProducerFactory` (`DefaultProducerFactory`) | Extension point that creates the underlying `KafkaProducer` |

## How a client method call is executed

`KafkaClientIntroductionAdvice.getProducer(context)` (`:533`) builds a `ProducerState` once per (target, method) and caches it in `producerMap`:

1. **Arguments.** It finds the body, key, topic, timestamp, partition and header arguments. If there is no `@MessageBody`, the first parameter that is not `@Bindable` becomes the body. If there is no topic at all, the call fails with `MessagingClientException`.
2. **Configuration.** It resolves the configuration bean: `kafka.producers.<id>` (`KafkaProducerConfiguration`, `@EachProperty`) when an id is set, else the default `AbstractKafkaProducerConfiguration`. It then applies the annotation overrides (client id, transactional id, `max.block.ms`, `acks`, `properties`).
3. **Serializers.** Unless `key.serializer` or `value.serializer` is configured, it picks serializers from the `SerdeRegistry` based on the argument types. The key defaults to `ByteArraySerializer`.
4. **Producer.** It creates the `Producer` via `beanContext.createBean(Producer.class, config)`. For transactional clients the producer is wrapped in `RecoveringTransactionalProducer`.
5. **`@KafkaPartitionKey`.** The partition is computed as `murmur2(serialized key) % partitionsFor(topic).size()`, the same algorithm Kafka's default partitioner uses for keys.

`intercept(...)` then dispatches on the method's result type:

| Return type | Behaviour |
|---|---|
| Synchronous (`void`, `RecordMetadata`, body type …) | `send(record).get()`, bounded by `maxBlock` when set. Wrapped in a transaction if transactional. Returns `RecordMetadata` converted to the return type, or the body value itself |
| `CompletableFuture` / `CompletionStage` | Asynchronous send. When an executor is configured, each call is submitted to it separately, so a multi-threaded executor does **not** keep call order (documented on `KafkaClient.executor`) |
| `Publisher` (Reactor `Flux`/`Mono`, …) | Builds a send `Flux`, subscribed on the executor when one is set |
| Body that is itself a `Publisher` | Each element emitted is sent as a record |

Errors are wrapped in `MessagingClientException` (`wrapException`).

## Transactional producer recovery

`RecoveringTransactionalProducer` (`kafka/src/main/java/io/micronaut/configuration/kafka/RecoveringTransactionalProducer.java:55`) implements `Producer`. It wraps a supplier rather than a single producer instance. When Kafka reports that the transactional id has expired (for example `InvalidPidMappingException`), `beginTransaction` replaces the underlying producer and tries again. To make that possible, the advice re-creates serializers for every new producer (`recreateSerializer`), so a serializer class configured this way must have a public no-argument constructor.

## Raw producer injection

`KafkaProducerFactory.getProducer(...)` (`kafka/src/main/java/io/micronaut/configuration/kafka/KafkaProducerFactory.java:98`) is a `@Bean @Any` factory method:

- Injecting `Producer<K,V>` or `KafkaProducer<K,V>` resolves the configuration and serializers from the injection point's generic types and from `@KafkaClient` qualifiers.
- Creating the bean directly, with an `AbstractKafkaProducerConfiguration` parameter and no injection point, is the path that `KafkaClientIntroductionAdvice` uses.
- If only one of `keySerializer`/`valueSerializer` is set, the factory throws `ConfigurationException`.

Producers are cached per `ClientKey` and closed on `@PreDestroy`.

## Related pages

- [Configuration, admin and observability](configuration-and-observability.md): `kafka.producers.*`, metrics and tracing applied to producers.
- [Kafka listeners](kafka-listener.md): `@SendTo` and the DLQ, which use `ProducerRegistry`.
