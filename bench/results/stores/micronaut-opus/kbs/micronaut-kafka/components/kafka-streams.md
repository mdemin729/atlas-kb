---
title: Kafka Streams
summary: The micronaut-kafka-streams module - kafka.streams.* configuration, KafkaStreamsFactory building and starting KafkaStreams beans, lifecycle events, interactive queries, health, metrics and shutdown.
order: 50
sources:
  - kafka-streams/build.gradle
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/KafkaStreamsFactory.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/KafkaStreamsConfiguration.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/AbstractKafkaStreamsConfiguration.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/ConfiguredStreamBuilder.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/InteractiveQueryService.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/health/KafkaStreamsHealth.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/metrics/KafkaStreamsMetrics.java
---

# Kafka Streams

`micronaut-kafka-streams` (`kafka-streams/`) integrates Apache Kafka Streams (`org.apache.kafka:kafka-streams`). It depends on `micronaut-kafka` for the base `kafka.*` configuration (`kafka-streams/build.gradle`).

## Programming model

1. The application writes a `@Factory` that injects a `ConfiguredStreamBuilder`, optionally qualified with `@Named("<stream-name>")`. The factory method defines the topology on the builder and returns `KStream`, `KTable` or `GlobalKTable` beans.
2. `KafkaStreamsFactory` builds one `KafkaStreams` instance per `ConfiguredStreamBuilder` and starts it.
3. The application can inject `KafkaStreams` or `InteractiveQueryService`, and can listen for `BeforeKafkaStreamStart` / `AfterKafkaStreamsStart`.

## Configuration

| Bean | Source | Notes |
|---|---|---|
| `KafkaStreamsConfiguration` | `@EachProperty("kafka.streams", primary = "default")` | One bean per `kafka.streams.<name>` entry. It inherits all of `kafka.*` (`KafkaDefaultConfiguration`), then applies the stream's own properties. The name `enabled` is reserved |
| `DefaultKafkaStreamsConfiguration` | Active when `kafka.streams.default` is missing | `@Named("default")` |
| `kafka.streams.enabled` | `KafkaStreamsConfiguration.ENABLED` | Set it to `false` to disable every streams bean |

Behaviour that is not obvious (`AbstractKafkaStreamsConfiguration.init`):

- If `application.id` is not set, it defaults to `micronaut.application.name`, else to Micronaut's default name.
- When the `test` environment is active, `state.dir` defaults to `<java.io.tmpdir>/<applicationName>`.
- `close-timeout` defaults to 3 s (`DEFAULT_CLOSE_TIMEOUT`). `leave-group-on-close` is bound to the configuration object and removed from the Kafka properties.
- Two extra keys in a stream's properties are read by the factory and not by Kafka:
  - `start-kafka-streams` (default `true`),
  - `uncaught-exception-handler` (a `StreamThreadExceptionResponse` name: `REPLACE_THREAD`, `SHUTDOWN_CLIENT` or `SHUTDOWN_APPLICATION`).

## KafkaStreamsFactory

`KafkaStreamsFactory` (`kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/KafkaStreamsFactory.java:69`):

| Factory method | Produces |
|---|---|
| `streamsBuilder` (`@EachBean(AbstractKafkaStreamsConfiguration)`) | A `ConfiguredStreamBuilder` carrying the properties, name, close timeout and leave-group flag |
| `kafkaStreams` (`@EachBean(ConfiguredStreamBuilder)`, `@Context`) | A started `KafkaStreams`. It is created eagerly at context startup |
| `interactiveQueryService` | An `InteractiveQueryService` over all known streams |
| `kafkaClientSupplier` (`@Secondary`) | `DefaultKafkaClientSupplier`, which an application can replace |

What `kafkaStreams(...)` does:

1. It resolves all `KStream`, `KTable` and `GlobalKTable` beans first. That forces the user factories to run and populate the builders.
2. It builds the `Topology`. An empty topology raises `DisabledBeanException`, so a builder that nobody uses produces no `KafkaStreams` bean.
3. It installs the uncaught exception handler when one is configured.
4. It publishes `BeforeKafkaStreamStart`, calls `start()`, and publishes `AfterKafkaStreamsStart`. When `start-kafka-streams=false`, the stream is built but neither started nor announced by these events.

If the handler responds `SHUTDOWN_APPLICATION`, the factory also stops the Micronaut `ApplicationContext` on a separate thread named `micronaut-kafka-streams-shutdown`.

### Shutdown

The factory implements `GracefulShutdownCapable`:

- `shutdownGracefully()` closes every stream asynchronously, only once. It uses `close(CloseOptions.leaveGroup(true).timeout(...))` when `leave-group-on-close` is set, otherwise `close(closeTimeout)`.
- `reportActiveTasks()` counts the streams that have not finished shutting down.
- `@PreDestroy close()` waits for the graceful shutdown to complete.

## Interactive queries

`InteractiveQueryService.getQueryableStore(storeName, storeType)` asks each `KafkaStreams` instance for the store in turn. Instances that throw `InvalidStateStoreException` are skipped. It returns the first store found, or `Optional.empty()`.

## Health and metrics

| Bean | Condition | Behaviour |
|---|---|---|
| `KafkaStreamsHealth` | `HealthIndicator` class on the classpath, `KafkaStreamsFactory` bean present, `kafka.health.streams.enabled` (default `true`) | Reports one health entry per stream, keyed by `application.id`, then `client.id`, then the thread name. A stream is UP when `state().isRunningOrRebalancing()`. Results are aggregated under the name `kafkaStreams` |
| `KafkaStreamsMetrics` | `micronaut.metrics.binders.kafka.streams.enabled` (default `true`) | Registers `KafkaStreamsMetricsReporter` with the streams configuration so that Kafka metrics reach Micrometer |

Micrometer and serde-api are `compileOnly` in this module, so applications must add them to use the metrics or serde features.
