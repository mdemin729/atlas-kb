---
title: Interfaces
summary: What micronaut-kafka publishes (Maven artifacts, annotations, SPIs, health and metrics) and consumes (Kafka brokers, kafka-clients, Micronaut modules, optional Micrometer and Brave).
order: 15
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - kafka/build.gradle
  - kafka-streams/build.gradle
  - kafka/src/main/java/io/micronaut/configuration/kafka/config/AbstractKafkaConfiguration.java
provides:
  - kind: package
    name: "io.micronaut.kafka:micronaut-kafka"
    note: Core Micronaut Kafka integration
  - kind: package
    name: "io.micronaut.kafka:micronaut-kafka-streams"
    note: Kafka Streams integration
  - kind: package
    name: "io.micronaut.kafka:micronaut-kafka-bom"
    note: BOM for the modules
consumes:
  - kind: service
    name: "Kafka cluster"
    note: Brokers addressed by kafka.bootstrap.servers
  - kind: package
    name: "org.apache.kafka:kafka-clients"
  - kind: package
    name: "org.apache.kafka:kafka-streams"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-core"
    note: Optional (compileOnly)
  - kind: package
    name: "io.zipkin.brave:brave-instrumentation-kafka-clients"
    note: Optional (compileOnly)
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-api"
    note: Optional (compileOnly) in kafka-streams
  - kind: package
    name: "com.fasterxml.jackson.core:jackson-core"
---

# Interfaces

The module and group names below come from `settings.gradle`, `gradle.properties` (`projectGroup=io.micronaut.kafka`) and the `project(...)` references. The published artifact ids `micronaut-kafka` and `micronaut-kafka-streams` follow the standardized naming and the `projects.micronautKafka` accessor. The repository exposes no HTTP, gRPC or CLI surface of its own.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.kafka:micronaut-kafka` | Core library: `@KafkaListener`, `@KafkaClient`, `@Topic`, `@KafkaKey`, `@KafkaPartition`, `@KafkaTimestamp`, `@KafkaPartitionKey`, `@KafkaScope`, `@ErrorStrategy` | `kafka/build.gradle`, `kafka/src/main/java/io/micronaut/configuration/kafka/annotation/` |
| package | `io.micronaut.kafka:micronaut-kafka-streams` | `KafkaStreamsFactory`, `ConfiguredStreamBuilder`, `InteractiveQueryService`, lifecycle events | `kafka-streams/build.gradle` |
| package | `io.micronaut.kafka:micronaut-kafka-bom` | Bill of materials | `kafka-bom/build.gradle` |
| other | SPIs | `KafkaListenerExceptionHandler`, `ConsumerRecordInterceptor`, `ConditionalRetryBehaviourHandler`, `SerdeRegistry`, `ConsumerRecordBinder`, `ConsumerSeekAware`, `ConsumerAware`, `KafkaConsumerProcessingObserver` | `kafka/src/main/java/io/micronaut/configuration/kafka/` |
| other | Registries | `ConsumerRegistry`, `ProducerRegistry`, `TransactionalProducerRegistry`, `KafkaSeeker` for runtime control | `kafka/src/main/java/io/micronaut/configuration/kafka/` |
| other | Application events | `KafkaConsumerSubscribedEvent`, `KafkaConsumerStartedPollingEvent`, `BeforeKafkaStreamStart`, `AfterKafkaStreamsStart` | `kafka/.../event/`, `kafka-streams/.../event/` |
| other | Health indicators | `kafka` (`KafkaHealthIndicator`), `kafkaStreams` (`KafkaStreamsHealth`) | `kafka/.../health/KafkaHealthIndicator.java`, `kafka-streams/.../health/KafkaStreamsHealth.java` |
| other | Micrometer binders | Kafka consumer, producer and Streams metrics | `kafka/.../metrics/`, `kafka-streams/.../metrics/` |
| other | Config properties | `kafka.*`, `kafka.consumers.<name>.*`, `kafka.producers.<name>.*`, `kafka.streams.<name>.*`, `kafka.health.*`, `kafka.admin.enabled`, `micronaut.metrics.binders.kafka.*` | `kafka/.../config/`, `KafkaStreamsConfiguration.java` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | Kafka cluster | Brokers set through `kafka.bootstrap.servers`; used for produce, consume, admin and streams. Topic names are defined by the application, not by this repository. | `AbstractKafkaConfiguration.java:46` |
| package | `org.apache.kafka:kafka-clients` | `api` dependency, version `4.4.0` | `kafka/build.gradle`, `gradle/libs.versions.toml` |
| package | `org.apache.kafka:kafka-streams` | `api` dependency of kafka-streams | `kafka-streams/build.gradle` |
| package | `com.fasterxml.jackson.core:jackson-core` | `api`, pinned above the transitive version | `kafka/build.gradle` |
| package | `io.micronaut.micrometer:micronaut-micrometer-core` | Optional, metrics | `kafka/build.gradle` |
| package | `io.zipkin.brave:brave-instrumentation-kafka-clients` | Optional, tracing | `kafka/build.gradle` |
| package | `io.micronaut.serde:micronaut-serde-api` | Optional, kafka-streams | `kafka-streams/build.gradle` |
| other | Micronaut runtime | `micronaut-core`, messaging, AOP, management (`HealthIndicator`), Reactor (`Flux`/`Mono` used in the main code) | imports in `KafkaConsumerProcessor.java`, `KafkaStreamsHealth.java` |
| other | Configuration | `kafka.bootstrap.servers` plus security settings such as SASL (`tests/tasks-sasl-plaintext`); values are application-provided, none are defined here | `tests/tasks-sasl-plaintext/` |

How Reactor and Micronaut core are declared as dependencies (versus transitive) was not determined from the build files read, so they are not listed in the machine-readable `consumes`.
