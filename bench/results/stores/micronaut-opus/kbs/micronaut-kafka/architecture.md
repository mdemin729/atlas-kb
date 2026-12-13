---
title: Architecture
summary: C4-style view of micronaut-kafka - the published modules, how they plug into a Micronaut application and Apache Kafka, key design decisions, and how directories map to parts.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - kafka/build.gradle
  - kafka-streams/build.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.kafka-module.gradle
  - kafka/src/main/java/io/micronaut/configuration/kafka/package-info.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/processor/KafkaConsumerProcessor.java
  - kafka/src/main/java/io/micronaut/configuration/kafka/intercept/KafkaClientIntroductionAdvice.java
  - kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/KafkaStreamsFactory.java
---

# Architecture

micronaut-kafka is a **library**, not a service. It is a set of Maven artifacts (group `io.micronaut.kafka`, see `gradle.properties`) that a Micronaut application puts on its classpath. Nothing in the repository runs on its own. At application startup the library uses Micronaut dependency injection and compile-time annotation metadata to:

- turn `@KafkaListener` beans into running Kafka consumers,
- turn `@KafkaClient` interfaces into Kafka producers,
- build `KafkaStreams` topologies from `ConfiguredStreamBuilder` beans,
- expose health, metrics and tracing integrations.

## Context view

```mermaid
flowchart LR
    dev["Application developer"]
    subgraph app["Micronaut application (JVM process)"]
        appcode["Application code<br/>@KafkaListener / @KafkaClient / stream factories"]
        lib["micronaut-kafka<br/>micronaut-kafka-streams"]
    end
    kafka["Apache Kafka cluster<br/>kafka.bootstrap.servers"]
    mgmt["micronaut-management<br/>health endpoint"]
    micrometer["Micrometer registry<br/>optional"]
    brave["Brave / Zipkin tracing<br/>optional"]
    okafka["Oracle OKafka<br/>alternative Consumer impl, tested"]
    dev -->|"annotates beans, writes config"| appcode
    appcode -->|"uses annotations and APIs"| lib
    lib -->|"consume / produce / admin / streams"| kafka
    lib -->|"HealthIndicator beans"| mgmt
    lib -->|"MetricsReporter"| micrometer
    lib -->|"wraps Consumer and Producer"| brave
    lib -.->|"Consumer interface"| okafka
```

The only external system the library talks to directly is a Kafka cluster (brokers at `kafka.bootstrap.servers`, defaulting to `localhost:9092` in `AbstractKafkaConfiguration`). Health, metrics and tracing hook into other Micronaut modules that the application may or may not include. `tests/okafka` checks that the consumer loop also works with Oracle's OKafka `Consumer` implementation running against Oracle Database.

## Container / module view

The Gradle build (`settings.gradle`, root project `kafka-parent`) contains these projects:

| Project | Published artifact | Role |
|---|---|---|
| `kafka` | `io.micronaut.kafka:micronaut-kafka` | Core integration: listeners, clients, config, binders, serdes, health, metrics, tracing, admin |
| `kafka-streams` | `io.micronaut.kafka:micronaut-kafka-streams` | Kafka Streams integration; depends on `kafka` (`api projects.micronautKafka`) |
| `kafka-bom` | `io.micronaut.kafka:micronaut-kafka-bom` | Bill of materials. Excludes the `tasks-sasl-plaintext` example (`kafka-bom/build.gradle`) |
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-python` | not published | Language-specific tests that also provide documentation snippets |
| `test-suite-kafka-utils` | not published | Shared Testcontainers Kafka helpers |
| `tests:tasks-sasl-plaintext` | not published | Sample application tested against SASL_PLAINTEXT Kafka |
| `tests:okafka` | not published | Tests against Oracle OKafka and Oracle Database Free |
| `buildSrc` | n/a | Convention plugins `io.micronaut.build.internal.kafka-*` |

Artifact names come from `useStandardizedProjectNames=true` in `settings.gradle`, which prefixes each project name with `micronaut-`.

```mermaid
flowchart TD
    subgraph streams["micronaut-kafka-streams"]
        ksf["KafkaStreamsFactory"]
        ksc["KafkaStreamsConfiguration<br/>kafka.streams.*"]
        iqs["InteractiveQueryService"]
        ksh["KafkaStreamsHealth"]
    end
    subgraph core["micronaut-kafka"]
        cfg["config<br/>KafkaDefaultConfiguration etc."]
        proc["processor<br/>KafkaConsumerProcessor + ConsumerState"]
        intercept["intercept<br/>KafkaClientIntroductionAdvice"]
        bind["bind<br/>ConsumerRecordBinderRegistry"]
        serde["serde<br/>CompositeSerdeRegistry, JsonObjectSerde"]
        factories["DefaultConsumerFactory<br/>DefaultProducerFactory<br/>ProducerRegistry"]
        obs["health / metrics / tracing.brave"]
        admin["admin<br/>AdminClientFactory, KafkaNewTopics"]
    end
    kc["org.apache.kafka:kafka-clients"]
    kst["org.apache.kafka:kafka-streams"]
    ksc --> cfg
    ksf --> ksc
    ksf --> kst
    proc --> cfg
    proc --> bind
    proc --> serde
    proc --> factories
    intercept --> serde
    intercept --> factories
    factories --> kc
    admin --> kc
    obs --> admin
```

Component pages:

- [Kafka listeners (consumer side)](components/kafka-listener.md)
- [Kafka clients (producer side)](components/kafka-client.md)
- [Kafka Streams](components/kafka-streams.md)
- [Configuration, admin and observability](components/configuration-and-observability.md)

## Key design decisions

### Annotation-driven, compile-time metadata

Users declare consumers and producers with annotations (`@KafkaListener`, `@Topic`, `@KafkaClient`, `@KafkaKey` …). `KafkaConsumerProcessor` implements `ExecutableMethodProcessor<Topic>`, so Micronaut gives it every method annotated with `@Topic` at startup. `@KafkaClient` is an `@Introduction` advice whose interceptor (`KafkaClientIntroductionAdvice`) implements the interface methods. Because all of this uses Micronaut's compile-time annotation metadata, there is no reflection-based scanning, and GraalVM native image is supported: `annotationProcessor mn.micronaut.graal` and `META-INF/native-image/.../native-image.properties` in `kafka`.

### Thin wrapper over the plain Kafka client

The library builds standard `org.apache.kafka.clients` objects: `Consumer`, `Producer`, `Admin` and `KafkaStreams`. Configuration under `kafka.*` is passed almost verbatim as Kafka `Properties` (`AbstractKafkaConfiguration.toKafkaProperties`). It adds no wire format or protocol of its own. The only conventions it writes onto records are the failure headers used for DLQ and retry topics (see [glossary](glossary.md)).

### One thread per consumer, on a dedicated executor

Each listener thread owns one `KafkaConsumer`. It runs `ConsumerState.threadPollLoop` on the `TaskExecutors.MESSAGE_CONSUMER` executor, which `ConsumerExecutorServiceConfig` defines as a scheduled pool of 75 threads unless the application configures its own. Kafka consumers are not thread-safe, so parallelism comes from `@KafkaListener(threads = N)`, which creates N consumers, not from sharing one consumer.

### Opt-in activation and optional integrations

- The whole `io.micronaut.configuration.kafka` package is disabled when `kafka.enabled=false` (`package-info.java`).
- Most beans also need `KafkaDefaultConfiguration`, which needs some `kafka` configuration to be present.
- Micrometer, Brave and management are `compileOnly` dependencies. Their beans are guarded by `@Requires(classes/beans=…)`, so they only activate when the application provides those libraries.

### Pinned, patched transitive dependencies

`kafka/build.gradle` excludes the `jackson-core` that `kafka-clients` brings in transitively and forces non-vulnerable `jackson-core`, `lz4-java` (`at.yawk.lz4`) and `snappy-java` versions, each with the advisory it fixes. Both library modules also force `io.micronaut.platform:micronaut-platform:5.2.5`.

## Directory layout

| Path | Contents |
|---|---|
| `kafka/src/main/java/io/micronaut/configuration/kafka/` | Root: factories, registries, `KafkaMessage`, `KafkaHeaders`, `ConsumerRecordInterceptor`, `ConsumerSeekAware` |
| `…/annotation/` | Public annotations and enums (`KafkaListener`, `KafkaClient`, `Topic`, `ErrorStrategy`, `OffsetStrategy` …) |
| `…/processor/` | Consumer runtime (`KafkaConsumerProcessor`, `ConsumerState*`, `NonBlockingRetryTopics`, `KafkaConsumerGroupManager`) |
| `…/intercept/` | `KafkaClientIntroductionAdvice` (producer implementation) |
| `…/bind/`, `…/bind/batch/` | Argument binders for listener methods |
| `…/config/` | `@ConfigurationProperties` / `@EachProperty` beans |
| `…/serde/` | Serde registry and JSON serde |
| `…/seek/` | `KafkaSeekOperations`, `KafkaSeeker` |
| `…/retry/` | `ConditionalRetryBehaviourHandler` |
| `…/exceptions/` | `KafkaListenerException`, default exception handler |
| `…/health/`, `…/metrics/`, `…/tracing/brave/` | Observability |
| `…/admin/` | `AdminClientFactory`, `KafkaNewTopics` |
| `…/scope/` | `KafkaCustomScope` for `@KafkaScope` beans |
| `kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/` | Streams module |
| `src/main/docs/guide/` | AsciiDoc user guide (published to GitHub Pages) |
| `buildSrc/` | Convention plugins |
