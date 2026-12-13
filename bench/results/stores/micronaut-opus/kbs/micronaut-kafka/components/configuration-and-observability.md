---
title: Configuration, admin and observability
summary: The kafka.* configuration tree and how it maps to beans, serde selection, the Admin client and topic creation, Kafka health indicator, Micrometer metrics reporters and Brave tracing.
order: 60
sources:
  - kafka/src/main/java/io/micronaut/configuration/kafka/package-info.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/config/AbstractKafkaConfiguration.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/config/KafkaDefaultConfiguration.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/config/KafkaConsumerConfiguration.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/config/KafkaProducerConfiguration.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/config/KafkaHealthConfigurationProperties.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/config/DefaultKafkaListenerExceptionHandlerConfigurationProperties.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/serde/CompositeSerdeRegistry.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/serde/JsonObjectSerde.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/admin/AdminClientFactory.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/admin/KafkaNewTopics.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/health/KafkaHealthIndicator.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/metrics/AbstractKafkaMetrics.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/metrics/KafkaConsumerMetrics.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/tracing/brave/BraveKafkaTracingFactory.java
---

# Configuration, admin and observability

This page covers the parts of `micronaut-kafka` that support listeners and clients: the configuration beans, serde selection, the admin client, and the health, metrics and tracing integrations.

## Configuration tree

Almost everything under `kafka.*` is passed straight through as Kafka client properties (`AbstractKafkaConfiguration.toKafkaProperties`). Keys that start with `embedded`, `consumers`, `producers` or `streams` are excluded, because they configure named sub-beans instead.

| Property / prefix | Bean | Notes |
|---|---|---|
| `kafka.enabled` | package-level `@Requires` (`package-info.java`) | `false` disables the whole `io.micronaut.configuration.kafka` package |
| `kafka.*` | `KafkaDefaultConfiguration` | Needs some `kafka` property to be present. `bootstrap.servers` defaults to `localhost:9092`. `security.protocol=SSL` is added automatically when any `ssl.*` key is set and `security.protocol` is not. `kafka.health-timeout` defaults to 10 s |
| `kafka.consumers.<name>.*` | `KafkaConsumerConfiguration` (`@EachProperty`, primary `default`) | Starts from the defaults, then adds the named block with raw key names. Selected by `@KafkaListener(id/groupId)` |
| `kafka.producers.<name>.*` | `KafkaProducerConfiguration` (`@EachProperty`, primary `default`) | Selected by `@KafkaClient(id)` |
| `kafka.streams.<name>.*` | `KafkaStreamsConfiguration` | See [Kafka Streams](kafka-streams.md) |
| `kafka.admin.enabled` | `AdminClientFactory` | Default `true` |
| `kafka.health.enabled`, `kafka.health.restricted` | `KafkaHealthConfigurationProperties` | Defaults `true` / `false` |
| `kafka.health.streams.enabled` | `KafkaStreamsHealth` | Default `true` |
| `kafka.default-listener-exception-handler.skip-record-on-deserialization-failure` | `DefaultKafkaListenerExceptionHandlerConfigurationProperties` | Default `true` |
| `kafka.default-listener-exception-handler.commit-record-on-deserialization-failure` | same | Default `false` |
| `micronaut.metrics.binders.kafka.enabled` | `KafkaConsumerMetrics`, `KafkaProducerMetrics` | Default `true` |
| `micronaut.metrics.binders.kafka.metric-name-style` | `KafkaMetricsConfigurationProperties` | `MICROMETER` (default) or `LEGACY` |
| `micronaut.metrics.binders.kafka.streams.enabled` | `KafkaStreamsMetrics` | Default `true` |
| `micronaut.executors.consumer` | overrides `ConsumerExecutorServiceConfig` | Default is a scheduled pool of 75 threads |

Credentials such as `sasl.jaas.config` or SSL keystores are ordinary Kafka properties under `kafka.*`. The library defines no secrets of its own.

When `kafka.consumers.default` or `kafka.producers.default` is absent, `DefaultKafkaConsumerConfiguration` and `DefaultKafkaProducerConfiguration` provide the defaults.

## Serialization (serde) selection

`CompositeSerdeRegistry` (`kafka/src/main/java/io/micronaut/configuration/kafka/serde/CompositeSerdeRegistry.java`) is the `@Primary` `SerdeRegistry`. For a given Java type it:

1. returns the cached serde if there is one,
2. otherwise tries Kafka's built-in `Serdes.serdeFrom(type)` (String, primitives, byte arrays, UUID, …),
3. otherwise asks the other `SerdeRegistry` beans in order. `JsonSerdeRegistry` supplies a `JsonObjectSerde` built on Micronaut's `JsonObjectSerializer`, so in practice it uses micronaut-serde or Jackson, whichever the application includes,
4. otherwise throws `SerializationException("No available serde for type: …")`.

Applications can add their own `SerdeRegistry` beans, or set `key.serializer` / `value.deserializer` explicitly. Explicit configuration always overrides automatic selection.

## Admin client and topic creation

- `AdminClientFactory` creates an `Admin` bean from `KafkaDefaultConfiguration` unless `kafka.admin.enabled=false`.
- `KafkaNewTopics` (`@Context`, `kafka/src/main/java/io/micronaut/configuration/kafka/admin/KafkaNewTopics.java`) runs when both an `Admin` bean and at least one `NewTopic` bean exist. At startup it calls `admin.createTopics(topics, options)`, using an optional `CreateTopicsOptions` bean. `getResult()` exposes the `CreateTopicsResult`.
- `KafkaConsumerGroupManager` uses `Admin` to delete unique consumer groups on shutdown (see [Kafka listeners](kafka-listener.md)).

## Health indicator

`KafkaHealthIndicator` (`kafka/src/main/java/io/micronaut/configuration/kafka/health/KafkaHealthIndicator.java:68`) is a Micronaut `HealthIndicator` registered under the id `kafka`.

- **Default mode.** It calls `Admin.describeCluster` with `kafka.health-timeout`, finds the controller broker, and reads that broker's configuration. It reports UP when the node count is at least `min.insync.replicas`. If that setting is missing it falls back to `offsets.topic.replication.factor`, then to `default.replication.factor`; the fallback exists for Confluent Cloud. Details include `clusterId`, `brokerId` and `nodes`. Without an `Admin` bean it reports DOWN with a hint to enable `kafka.admin.enabled` or `kafka.health.restricted`.
- **Restricted mode** (`kafka.health.restricted=true`). It only checks connectivity, with a `NetworkClient` from `NetworkClientCreator` (`DefaultNetworkClientCreator`). No cluster-wide permissions are needed.

The HTTP `/health` endpoint itself comes from `micronaut-management`, which the application must include. The library declares it only as `compileOnly` (`buildSrc/.../io.micronaut.build.internal.kafka-module.gradle`).

## Metrics

`KafkaConsumerMetrics`, `KafkaProducerMetrics` and `KafkaStreamsMetrics` are `@RequiresMetrics @Context` listeners for `BeanCreatedEvent`s of the consumer, producer and streams configuration beans. When one of those configurations is created, the listener adds a reporter class to Kafka's `metric.reporters`, unless `metric.reporters` is already set (`AbstractKafkaMetrics`). The reporters are `ConsumerKafkaMetricsReporter`, `ProducerKafkaMetricsReporter` and `KafkaStreamsMetricsReporter`. Kafka instantiates them, and they then forward Kafka metrics to the Micrometer `MeterRegistry`. `PrometheusRegistryUtils` and `metrics/builder/*` deal with meter types and naming for Prometheus.

## Tracing (Brave)

- `BraveKafkaTracingFactory` creates a `KafkaTracing` bean when the class `brave.kafka.clients.KafkaTracing` is on the classpath and a Brave `Tracing` bean exists.
- `BraveKafkaConsumerTracingInstrumentation` and `BraveKafkaProducerTracingInstrumentation` listen for `BeanCreatedEvent<Consumer>` and `BeanCreatedEvent<Producer>`, and replace each new consumer or producer with `kafkaTracing.consumer(...)` / `kafkaTracing.producer(...)`.

Because listeners and clients always obtain their consumers and producers through `beanContext.createBean`, they are traced automatically.

`KafkaConsumerProcessingObserver` (root package) is an optional hook that an observability module can implement to observe each record's processing. The processor resolves it fail-open (`KafkaConsumerProcessor.resolveProcessingObserver`): if the observer cannot be created, records are still processed, just without observation. No implementation exists in this repository.
