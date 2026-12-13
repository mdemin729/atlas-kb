---
title: Producers (@KafkaClient)
summary: How @KafkaClient interfaces are implemented by KafkaClientIntroductionAdvice - sync, async and reactive sends, transactions, batch sends and producer configuration.
order: 30
sources:
  - kafka/src/main/java/io/micronaut/configuration/kafka/intercept/KafkaClientIntroductionAdvice.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/config/KafkaProducerConfiguration.java
---

# Producers (@KafkaClient)

## Responsibility

Developers declare an interface annotated with `@KafkaClient` and methods annotated with `@Topic`. `KafkaClientIntroductionAdvice` (`kafka/src/main/java/io/micronaut/configuration/kafka/intercept/KafkaClientIntroductionAdvice.java:107`) is the `@InterceptorBean(KafkaClient.class)` `MethodInterceptor` that supplies the implementation at runtime. It also implements `AutoCloseable` and closes its producers on `@PreDestroy`.

## Send modes

`intercept` chooses by the method's `InterceptedMethod.resultType()`:

| Return type | Behaviour |
|---|---|
| `CompletionStage` / `CompletableFuture` | Async send. If the client has a configured executor the send runs on it. |
| Reactive `Publisher` (Flux/Mono) | Returns a `Flux`; subscribed on the executor if configured. |
| Synchronous (including `void`) | Blocks on `producer.send(record).get()`, bounded by `maxBlock` when set. |

The default result type for an `Object` return is `RecordMetadata`. If the body argument itself is reactive, the advice builds a send `Flux` for it, and a synchronous method then blocks on that `Flux`.

## Details worth knowing

- **Per-method producer state.** `producerMap` caches a `ProducerState` per `ProducerKey`. The state holds the Kafka `Producer`, key and value suppliers, headers, partition settings, `maxBlock`, the executor, and the `transactional` and `isBatchSend` flags.
- **Transactions.** For transactional clients the advice calls `beginTransaction()` before the send. `RecoveringTransactionalProducer` and `TransactionalProducerRegistry` (core package) handle producer recovery, for example after fencing. The rest of the commit and abort path was not read.
- **Batch send.** With `isBatchSend`, an array or `Iterable` body is sent one record at a time and the results are collected into a list.
- **Record fields.** `@KafkaKey`, `@KafkaPartition`, `@KafkaPartitionKey`, `@KafkaTimestamp`, `@MessageHeader` and `@MessageBody` select the key, partition, timestamp, headers and value.
- **Serialization.** Serializers are looked up through `SerdeRegistry` (default JSON via `JsonSerdeRegistry`) unless configured explicitly. The key default is `ByteArraySerializer`.
- **Config.** Producer settings come from `kafka.producers.<id>.*` (`@EachProperty`, primary `default`), falling back to the global `kafka.*` defaults. `ProducerRegistry` / `DefaultProducerFactory` create the underlying clients.

## Related

[Consumers](consumers.md), [Interfaces](../interfaces.md).
