---
title: micronaut-kafka
summary: Micronaut framework library that turns annotated beans into Apache Kafka consumers, producers and Kafka Streams topologies, with config, health, metrics and tracing integration.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
---

# micronaut-kafka

micronaut-kafka integrates Apache Kafka with the Micronaut framework. It is a **library** published to Maven Central under the group `io.micronaut.kafka`, as `micronaut-kafka`, `micronaut-kafka-streams` and `micronaut-kafka-bom`. Applications add it as a dependency; nothing in this repository runs on its own. This checkout is release `6.3.1`, built on Micronaut 5.2 and Kafka clients 4.4.0.

The core module lets application code be written declaratively:

- **Consuming.** Annotate a bean with `@KafkaListener` and its methods with `@Topic`. The library creates and subscribes `KafkaConsumer`s, deserializes and binds records to method arguments, and runs one poll loop per consumer thread. It commits offsets according to an `OffsetStrategy` and handles failures through `ErrorStrategy`: blocking retries, non-blocking retry topics, or a dead-letter topic.
- **Producing.** Annotate an interface with `@KafkaClient`. The library implements it with producers that are configured, cached and optionally transactional, and supports synchronous, `CompletableFuture` and reactive return types.
- **Supporting pieces.** Configuration binding under `kafka.*`, automatic serde selection (Kafka built-ins, then JSON), an `Admin` client with topic creation, a health indicator, Micrometer metrics reporters and Brave tracing.

The streams module builds and manages the lifecycle of `KafkaStreams` instances from `ConfiguredStreamBuilder` beans, and adds interactive queries and streams health.

Main technologies: Java, built and tested on JDK 25/GraalVM; Micronaut 5 (compile-time DI, AOP introduction advice, GraalVM native-image support), Apache Kafka clients and Kafka Streams 4.4.0, Project Reactor, and Gradle with Micronaut build plugins. Tests use Testcontainers (Kafka, Oracle Database Free for OKafka), with test suites written in Java, Groovy, Kotlin and Python.

```mermaid
flowchart LR
    app["Micronaut application<br/>listeners, clients, stream factories"]
    subgraph lib["micronaut-kafka (this repo)"]
        core["micronaut-kafka"]
        streams["micronaut-kafka-streams"]
        bom["micronaut-kafka-bom"]
    end
    kafka["Apache Kafka brokers"]
    obs["Micrometer, Brave,<br/>micronaut-management (optional)"]
    app -->|"depends on"| core
    app -->|"depends on"| streams
    app -.->|"imports versions"| bom
    streams --> core
    core -->|"consume, produce, admin"| kafka
    streams -->|"Kafka Streams"| kafka
    core -->|"health, metrics, tracing"| obs
```

## Pages

- [Architecture](architecture.md): C4-style view of micronaut-kafka: the published modules, how they plug into a Micronaut application and Apache Kafka, key design decisions, and how directories map to parts.
- [Interfaces](interfaces.md): what micronaut-kafka provides (Maven artifacts, annotations, beans, health indicators, record headers) and what it consumes (Kafka brokers, kafka-clients/kafka-streams and Micronaut libraries, `kafka.*` configuration).
- [Kafka listeners (consumer side)](components/kafka-listener.md): how `@KafkaListener`/`@Topic` beans become Kafka consumers: `KafkaConsumerProcessor`, the `ConsumerState` poll loop, offset strategies, error strategies, retry topics, DLQ, interceptors, seek and pause/resume.
- [Kafka clients (producer side)](components/kafka-client.md): how `@KafkaClient` interfaces are implemented by `KafkaClientIntroductionAdvice`, how producers are configured, cached and made transactional, and how `KafkaProducerFactory`/`ProducerRegistry` supply raw producers.
- [Kafka Streams](components/kafka-streams.md): the micronaut-kafka-streams module: `kafka.streams.*` configuration, `KafkaStreamsFactory` building and starting `KafkaStreams` beans, lifecycle events, interactive queries, health, metrics and shutdown.
- [Configuration, admin and observability](components/configuration-and-observability.md): the `kafka.*` configuration tree and how it maps to beans, serde selection, the Admin client and topic creation, the Kafka health indicator, Micrometer metrics reporters and Brave tracing.
- [Runtime flows](flows.md): sequence diagrams for listener startup, the per-record consume/commit loop, blocking retry vs retry-topic/DLQ error handling, a `@KafkaClient` send, and Kafka Streams startup.
- [Development](development.md): how to build and test micronaut-kafka: Gradle multi-project layout, JDK 25/GraalVM, Testcontainers-based test suites (Java, Groovy, Kotlin, Python, OKafka), CI workflows and the release process.
- [Glossary](glossary.md): definitions of micronaut-kafka-specific terms: listener id vs group id, consumer creation strategy, offset and error strategies, retry topics, DLQ headers, `KafkaScope`, `ConfiguredStreamBuilder` and more.
