---
title: Interfaces
summary: What micronaut-kafka provides (Maven artifacts, annotations, beans, health indicators, record headers) and what it consumes (Kafka brokers, kafka-clients/kafka-streams and Micronaut libraries, kafka.* configuration).
order: 20
sources:
  - gradle.properties
  - settings.gradle
  - gradle/libs.versions.toml
  - kafka/build.gradle
  - kafka-streams/build.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.kafka-module.gradle
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/ConsumerState.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/health/KafkaHealthIndicator.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/health/KafkaStreamsHealth.java
provides:
  - kind: package
    name: "io.micronaut.kafka:micronaut-kafka"
    note: Core Micronaut integration for Kafka consumers, producers, admin, health, metrics, tracing
  - kind: package
    name: "io.micronaut.kafka:micronaut-kafka-streams"
    note: Kafka Streams integration, depends on micronaut-kafka
  - kind: package
    name: "io.micronaut.kafka:micronaut-kafka-bom"
    note: Bill of materials aligning the module versions
consumes:
  - kind: service
    name: "kafka"
    note: Apache Kafka brokers addressed via kafka.bootstrap.servers (default localhost:9092)
  - kind: package
    name: "org.apache.kafka:kafka-clients"
  - kind: package
    name: "org.apache.kafka:kafka-streams"
    note: Only by micronaut-kafka-streams
  - kind: package
    name: "io.micronaut:micronaut-messaging"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "com.fasterxml.jackson.core:jackson-core"
    note: Version forced to a non-vulnerable release
  - kind: package
    name: "at.yawk.lz4:lz4-java"
    note: Constraint replacing the vulnerable transitive lz4-java
  - kind: package
    name: "org.xerial.snappy:snappy-java"
    note: Constraint replacing the vulnerable transitive snappy-java
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-core"
    note: Optional (compileOnly), enables metrics
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-prometheus"
    note: Optional (compileOnly)
  - kind: package
    name: "io.zipkin.brave:brave-instrumentation-kafka-clients"
    note: Optional (compileOnly), enables Brave tracing
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: Optional (compileOnly), health indicators
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-api"
    note: Optional (compileOnly) in micronaut-kafka-streams
---

# Interfaces

micronaut-kafka is a library. What it "provides" is a set of Maven artifacts and the Java API inside them. What it "consumes" is a Kafka cluster plus a handful of libraries. **It defines no fixed topic names**: every topic it reads or writes, including DLQ and retry topics, is named by the application in `@Topic`, `@SendTo`, `@ErrorStrategy(dlq=…, retryTopicSuffixes=…)` or in configuration.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.kafka:micronaut-kafka` | Core module (project `kafka`). Java package `io.micronaut.configuration.kafka` | `gradle.properties` (`projectGroup`), `settings.gradle` (`useStandardizedProjectNames`), `README.md` |
| package | `io.micronaut.kafka:micronaut-kafka-streams` | Streams module (project `kafka-streams`). Package `io.micronaut.configuration.kafka.streams` | `settings.gradle`, `kafka-streams/build.gradle` |
| package | `io.micronaut.kafka:micronaut-kafka-bom` | BOM (project `kafka-bom`) | `kafka-bom/build.gradle` |
| other (Java API) | `@KafkaListener`, `@Topic`, `@Topics`, `@ErrorStrategy`, `ErrorStrategyValue`, `OffsetStrategy`, `OffsetReset`, `ConsumerCreationStrategy` | Consumer annotations and enums | `kafka/src/main/java/io/micronaut/configuration/kafka/annotation/` |
| other (Java API) | `@KafkaClient`, `@KafkaKey`, `@KafkaPartition`, `@KafkaPartitionKey`, `@KafkaTimestamp`, `@KafkaScope` | Producer and scope annotations | same |
| other (Java API) | `ConsumerRegistry`, `ProducerRegistry`, `TransactionalProducerRegistry`, `ConsumerAware`, `ConsumerSeekAware`, `ConsumerRecordInterceptor`, `KafkaAcknowledgement`, `KafkaMessage`, `KafkaHeaders`, `KafkaSeekOperations`, `KafkaSeeker`, `KafkaListenerExceptionHandler`, `ConditionalRetryBehaviourHandler`, `SerdeRegistry`, `ConsumerFactory`, `ProducerFactory`, `KafkaConsumerProcessingObserver` | Runtime APIs and extension points | `kafka/src/main/java/io/micronaut/configuration/kafka/` |
| other (Java API) | `ConfiguredStreamBuilder`, `KafkaStreamsFactory`, `InteractiveQueryService`, `BeforeKafkaStreamStart`, `AfterKafkaStreamsStart` | Streams APIs and events | `kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/` |
| other (app events) | `KafkaConsumerSubscribedEvent`, `KafkaConsumerStartedPollingEvent` | Published through Micronaut's `ApplicationEventPublisher` | `kafka/src/main/java/io/micronaut/configuration/kafka/event/` |
| other (health) | Health indicator `kafka` | `KafkaHealthIndicator`, shown on the application's management health endpoint | `kafka/src/main/java/io/micronaut/configuration/kafka/health/KafkaHealthIndicator.java:72` |
| other (health) | Health indicator `kafkaStreams` | `KafkaStreamsHealth`, one entry per stream `application.id` | `kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/health/KafkaStreamsHealth.java:63` |
| other (record headers) | `micronaut-kafka-exception-class`, `micronaut-kafka-exception-message`, `micronaut-kafka-original-topic`, `micronaut-kafka-original-partition`, `micronaut-kafka-original-offset` | Added to records published to a DLQ or retry topic | `kafka/src/main/java/io/micronaut/configuration/kafka/processor/ConsumerState.java:85` |
| other (record headers) | `micronaut-kafka-retry-attempt`, `micronaut-kafka-retry-due-timestamp` | Added to records published to retry topics (`RETRY_TOPIC_ON_ERROR`) | `ConsumerState.java:90` |
| other (executor) | `message-consumer` executor (`TaskExecutors.MESSAGE_CONSUMER`) | Scheduled, 75 threads, unless `micronaut.executors.consumer` is configured | `kafka/src/main/java/io/micronaut/configuration/kafka/executor/ConsumerExecutorServiceConfig.java` |

The library itself exposes no HTTP endpoints, CLI commands or scheduled jobs. The guide mentions the Micronaut CLI `kafka` feature (`mn create-app … --features kafka`), but that CLI lives outside this repository (`src/main/docs/guide/kafkaCli.adoc`).

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `kafka` | Kafka brokers at `kafka.bootstrap.servers`, defaulting to `localhost:9092`. Uses the consumer, producer, admin (describeCluster, describeConfigs, createTopics, deleteConsumerGroups) and streams protocols | `kafka/src/main/java/io/micronaut/configuration/kafka/config/AbstractKafkaConfiguration.java:60`, `kafka/src/main/java/io/micronaut/configuration/kafka/health/KafkaHealthIndicator.java`, `admin/KafkaNewTopics.java`, `processor/KafkaConsumerGroupManager.java` |
| package | `org.apache.kafka:kafka-clients` | `api` dependency, managed version `4.4.0` | `kafka/build.gradle`, `gradle/libs.versions.toml` |
| package | `org.apache.kafka:kafka-streams` | `api` dependency of the streams module | `kafka-streams/build.gradle` |
| package | `io.micronaut:micronaut-messaging` | `api`. Provides `@MessageListener`, `@MessageBody`, `@MessageHeader`, `@SendTo` | `buildSrc/src/main/groovy/io.micronaut.build.internal.kafka-module.gradle` |
| package | `io.micronaut:micronaut-json-core` | `api`. Provides `JsonObjectSerializer`, used by `JsonObjectSerde` | same |
| package | `io.projectreactor:reactor-core` | `implementation` (`mn.reactor`). Used for Flux/Mono in clients and the consumer loop | same |
| package | `com.fasterxml.jackson.core:jackson-core` | Forced to 2.23.0 (`api`) | `kafka/build.gradle` |
| package | `at.yawk.lz4:lz4-java` | Version constraint | `kafka/build.gradle`, `gradle/libs.versions.toml` |
| package | `org.xerial.snappy:snappy-java` | Version constraint 1.1.10.12 | `kafka/build.gradle` |
| package | `io.micronaut.micrometer:micronaut-micrometer-core` | Optional. Metrics binders | `kafka/build.gradle`, `kafka-streams/build.gradle` |
| package | `io.micronaut.micrometer:micronaut-micrometer-registry-prometheus` | Optional. Prometheus naming helpers | `kafka/build.gradle` |
| package | `io.zipkin.brave:brave-instrumentation-kafka-clients` | Optional. Brave `KafkaTracing` | `kafka/build.gradle` |
| package | `io.micronaut:micronaut-management` | Optional. `HealthIndicator` API | `buildSrc/.../io.micronaut.build.internal.kafka-module.gradle` |
| package | `io.micronaut.serde:micronaut-serde-api` | Optional, streams module | `kafka-streams/build.gradle` |
| configuration | `kafka.*`, `kafka.consumers.*`, `kafka.producers.*`, `kafka.streams.*`, `kafka.health.*`, `kafka.admin.enabled`, `kafka.enabled`, `micronaut.metrics.binders.kafka.*`, `micronaut.executors.consumer` | See [configuration](components/configuration-and-observability.md#configuration-tree). Credentials (SASL/SSL) are ordinary Kafka properties under `kafka.*` | `kafka/src/main/java/io/micronaut/configuration/kafka/config/` |
| topic | application-defined | All topic names come from application annotations or configuration. Nothing is hard-coded | `annotation/Topic.java`, `annotation/ErrorStrategy.java` |
