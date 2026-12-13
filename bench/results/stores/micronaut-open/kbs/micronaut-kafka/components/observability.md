---
title: Configuration, health, metrics and admin
summary: Configuration property prefixes, the Kafka health indicator, Micrometer metrics binders, the Admin client and NewTopic creation in the core kafka module.
order: 50
sources:
  - kafka/src/main/java/io/micronaut/configuration/kafka/config/AbstractKafkaConfiguration.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/health/KafkaHealthIndicator.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/admin/AdminClientFactory.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/metrics/KafkaMetricsConfigurationProperties.java
---

# Configuration, health, metrics and admin

## Configuration properties

| Property prefix | Bean | Notes |
|---|---|---|
| `kafka` | `KafkaDefaultConfiguration` | Active only if some `kafka` property is set and `kafka.enabled` is not `false`. Provides defaults to all clients. |
| `kafka.consumers.<name>` | `KafkaConsumerConfiguration` (`@EachProperty`, primary `default`) | Per-listener overrides, selected by listener `id` or `groupId` |
| `kafka.producers.<name>` | `KafkaProducerConfiguration` (`@EachProperty`, primary `default`) | Per-client overrides |
| `kafka.health.enabled` | `KafkaHealthConfigurationProperties` | Default true |
| `kafka.default-listener-exception-handler` | `DefaultKafkaListenerExceptionHandlerConfigurationProperties` | Default exception handler options |
| `kafka.admin.enabled` | `AdminClientFactory` | Default true |
| `micronaut.metrics.binders.kafka` | `KafkaMetricsConfigurationProperties` | Metrics options |
| `kafka.streams.*` | see [Kafka Streams module](kafka-streams.md) | |

Prefix constants are defined in the `config` package (for example `AbstractKafkaConfiguration.PREFIX = "kafka"`, line 46). The consumer executor is configured by `ConsumerExecutorServiceConfig` in package `executor`.

## Health

`KafkaHealthIndicator` (indicator id `kafka`) is a `HealthIndicator` that also implements `ClusterResourceListener` to learn the cluster id. It uses an `Admin` client when available and a `NetworkClient` created by `NetworkClientCreator` to probe the broker. Its details include `brokerId`, `clusterId` and `nodes`. It reads the cluster `offsets.topic.replication.factor` (falling back to `default.replication.factor` for Confluent Cloud) and compares it with the number of nodes. Enable or disable with `kafka.health.enabled`.

## Metrics

`KafkaConsumerMetrics` and `KafkaProducerMetrics` are registered when `micronaut.metrics.binders.kafka.enabled` is true (the default). `ConsumerKafkaMetricsReporter` and `ProducerKafkaMetricsReporter` are Kafka `MetricsReporter`s that feed Micrometer meters. `MetricNameStyle` and `KafkaMetricMeterTypeRegistry` decide the meter names and types. Micrometer is `compileOnly`, so the application must add it. `PrometheusRegistryUtils` exists for Prometheus-specific handling.

## Admin client and topic creation

`AdminClientFactory` exposes an `Admin` bean unless `kafka.admin.enabled=false`. When both an `Admin` and `NewTopic` beans exist, `KafkaNewTopics` creates the topics at startup. `KafkaNewTopics` is declared with `@Requires(bean = NewTopic.class)`, so applications declare topics by providing `NewTopic` beans.

## Tracing

Brave Kafka instrumentation is `compileOnly` and `micronaut-tracing-core` is a test runtime dependency, which indicates optional tracing support. The exact wiring was not read.
