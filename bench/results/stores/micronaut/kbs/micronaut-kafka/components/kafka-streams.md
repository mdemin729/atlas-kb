---
title: Kafka Streams module
summary: The kafka-streams module - KafkaStreamsFactory builds KafkaStreams beans from kafka.streams.* config and KStream/KTable beans, with lifecycle events, interactive queries, health and metrics.
order: 40
sources:
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/KafkaStreamsFactory.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/KafkaStreamsConfiguration.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/health/KafkaStreamsHealth.java
---

# Kafka Streams module

## Responsibility

Artifact `micronaut-kafka-streams` wires Apache Kafka Streams into Micronaut. The `kafka-streams` project has an `api` dependency on the core module and on `org.apache.kafka:kafka-streams`.

## Configuration

`KafkaStreamsConfiguration` is an `@EachProperty("kafka.streams")` with primary `default` (`KafkaStreamsConfiguration.java:39-48`). Each child key (for example `kafka.streams.my-app.application-id`) is one independent Streams application. The global property `kafka.streams.enabled` (default true) switches the module off. A bare `enabled` key is rejected as a stream name with a `DisabledBeanException`.

## Wiring (`KafkaStreamsFactory`)

```mermaid
flowchart TD
    cfg["AbstractKafkaStreamsConfiguration (per name)"] -->|"@EachBean"| builder["ConfiguredStreamBuilder"]
    userBeans["User beans: KStream, KTable, GlobalKTable"] --> factory
    builder --> factory["KafkaStreamsFactory.kafkaStreams()"]
    supplier["KafkaClientSupplier (default, @Secondary)"] --> factory
    factory --> ks["KafkaStreams bean (@Context)"]
    factory --> iq["InteractiveQueryService"]
    ks --> health["KafkaStreamsHealth"]
    ks --> metrics["KafkaStreamsMetrics"]
```

- `streamsBuilder` creates one `ConfiguredStreamBuilder` per configuration.
- `kafkaStreams` (`@EachBean(ConfiguredStreamBuilder.class)`, `@Context`, so created eagerly at startup) resolves all `KStream`, `KTable` and `GlobalKTable` beans first, so the user's factory methods register their nodes on the builder, and then builds the `Topology`. If the topology has no sub-topologies and no global stores, it throws `DisabledBeanException` and no `KafkaStreams` is created for that name.
- The `start-kafka-streams` property (default `true`) controls whether the instance is started. When it starts, `BeforeKafkaStreamStart` is published, then `kafkaStreams.start()`, then `AfterKafkaStreamsStart`.
- `uncaught-exception-handler` accepts a `StreamThreadExceptionResponse` name, case-insensitive. `SHUTDOWN_APPLICATION` additionally requests application shutdown. Invalid values are ignored with a warning.
- `InteractiveQueryService` is a singleton built from all started streams. It is used for state-store queries.

## Shutdown

`KafkaStreamsFactory` implements `GracefulShutdownCapable`. `shutdownGracefully()` closes every stream asynchronously, once, and shares one future between callers. `reportActiveTasks()` counts streams that have not completed shutdown.

## Health and metrics

- `KafkaStreamsHealth` (name `kafkaStreams`) reports one `HealthResult` per stream, named by the application id. It is UP while the state is running or rebalancing and includes thread and task details. Toggle with `kafka.health.streams.enabled` (default true).
- `KafkaStreamsMetrics` and `KafkaStreamsMetricsReporter` bind Streams metrics to Micrometer, toggled by `micronaut.metrics.binders.kafka.streams.enabled`.
- `TaskIdSerde` supports serializing task ids in health details.

Related: [Architecture](../architecture.md), [Observability and admin](observability.md).
