---
title: micronaut-kafka overview
summary: Micronaut library modules (micronaut-kafka and micronaut-kafka-streams) that integrate Apache Kafka producers, consumers and Kafka Streams through annotations, config, health and metrics.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---

# micronaut-kafka

micronaut-kafka (`io.micronaut.kafka`, version 6.3.1) integrates Micronaut with Apache Kafka. It is a set of libraries, not a service. Applications add the dependency and then declare consumers with `@KafkaListener` and `@Topic`, and producers as `@KafkaClient` interfaces. Micronaut implements both at compile and startup time with no reflection.

The `kafka` module covers consumer and producer lifecycle, argument binding, serdes, error and retry strategies (including retry topics), seeking, pause and resume, an admin client, a health indicator and Micrometer metrics. The `kafka-streams` module builds `KafkaStreams` instances from `kafka.streams.*` configuration and `KStream` beans, and adds interactive queries, health and metrics. A BOM module is also published.

Main technologies: Java, Gradle with Micronaut build plugins, Micronaut 5.2 and `kafka-clients` 4.4.0. Tests use Testcontainers and also cover Groovy, Kotlin, Python and GraalVM native image.

```mermaid
flowchart LR
    app["Micronaut application"] --> core["kafka module"]
    app --> streams["kafka-streams module"]
    streams --> core
    core -->|"Kafka protocol"| broker["Kafka cluster"]
    streams -->|"Kafka protocol"| broker
    core --> mgmt["Health and Micrometer"]
```

## Pages

- [Architecture](architecture.md): context, modules, design decisions and directory layout.
- [Interfaces](interfaces.md): published artifacts and SPIs, and consumed brokers and libraries.
- [Consumers](components/consumers.md): `@KafkaListener` processing, error strategies, retry topics.
- [Producers](components/producers.md): `@KafkaClient` introduction advice, send modes, transactions.
- [Kafka Streams module](components/kafka-streams.md): factory, lifecycle, interactive queries, health.
- [Configuration, health, metrics and admin](components/observability.md): property prefixes, health, metrics and topic creation.
- [Runtime flows](flows.md): startup, consume with retry, produce, streams startup.
- [Development](development.md): build, tests, CI and release.
