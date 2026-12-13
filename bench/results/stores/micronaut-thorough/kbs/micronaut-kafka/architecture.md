---
title: Architecture
summary: Context and module view of micronaut-kafka - the kafka and kafka-streams libraries, their dependencies on Micronaut and Apache Kafka, design decisions, and the directory layout.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - kafka/build.gradle
  - kafka-streams/build.gradle
  - kafka-bom/build.gradle
---

# Architecture

## Context

micronaut-kafka (group `io.micronaut.kafka`, version `6.3.1`, `gradle.properties`) is a library, not a deployable service. It is embedded in a Micronaut application and talks to a Kafka cluster on that application's behalf.

```mermaid
flowchart LR
    dev["Application developer"]
    subgraph app["Micronaut application"]
        code["Beans with @KafkaListener, @KafkaClient, KStream factories"]
        lib["micronaut-kafka / micronaut-kafka-streams"]
    end
    broker["Kafka cluster (brokers)"]
    mgmt["Micronaut management endpoints (/health, /metrics)"]
    micrometer["Micrometer registry"]
    dev --> code
    code --> lib
    lib -->|"produce, consume, admin, streams"| broker
    lib -->|"HealthIndicator"| mgmt
    lib -->|"Kafka client metrics as meters"| micrometer
```

Counterparts are not hard-coded: the broker address comes from `kafka.bootstrap.servers` and the other `kafka.*` properties (`kafka/src/main/java/io/micronaut/configuration/kafka/config/AbstractKafkaConfiguration.java:46`).

## Modules

| Gradle project | Artifact | Role |
|---|---|---|
| `kafka` | `io.micronaut.kafka:micronaut-kafka` | Core: annotations, consumer processor, producer introduction advice, serdes, config, health, metrics, admin |
| `kafka-streams` | `io.micronaut.kafka:micronaut-kafka-streams` | Kafka Streams integration; `api` depends on `kafka` |
| `kafka-bom` | `io.micronaut.kafka:micronaut-kafka-bom` | BOM for the published modules (`kafka-bom/build.gradle`) |
| `tests:okafka`, `tests:tasks-sasl-plaintext` | not published | Tests against Oracle OKafka and an SASL example (excluded from the BOM) |
| `test-suite`, `-groovy`, `-kotlin`, `-python`, `-kafka-utils` | not published | Integration test suites and shared helpers |

```mermaid
flowchart TD
    streams["kafka-streams"] --> core["kafka (core)"]
    core --> kclients["org.apache.kafka:kafka-clients"]
    streams --> kstreams["org.apache.kafka:kafka-streams"]
    core -.->|"compileOnly, optional"| micrometer["micronaut-micrometer"]
    core -.->|"compileOnly, optional"| brave["brave-instrumentation-kafka-clients"]
    core --> mncore["Micronaut core, messaging, AOP, Reactor"]
    bom["kafka-bom"] -.-> core
    bom -.-> streams
```

`kafka-clients` is an `api` dependency of `kafka`, so users get the Kafka client types transitively (`kafka/build.gradle`). Micrometer and Brave are `compileOnly`; related beans are conditional on them being present (not verified in every class).

## Key design decisions

- **Compile-time DI and AOP.** Listeners are found by `KafkaConsumerProcessor`, an `ExecutableMethodProcessor<Topic>`, at bean-definition time. Producers are interfaces implemented by an introduction advice (`KafkaClientIntroductionAdvice`). This keeps reflection out of the runtime and suits GraalVM native image (CI runs `graalvm-latest.yml`).
- **Annotation-driven API.** Behaviour is declared through `io.micronaut.configuration.kafka.annotation.*` (`@KafkaListener`, `@Topic`, `@KafkaClient`, `@KafkaKey`, ...). See [Consumers](components/consumers.md) and [Producers](components/producers.md).
- **Named configurations.** `kafka.consumers.<name>` and `kafka.producers.<name>` are `@EachProperty` beans with a `default` primary. Application-level `kafka.*` properties are defaults that every client inherits.
- **Pluggable behaviour via beans.** Exception handling (`KafkaListenerExceptionHandler`), record interception (`ConsumerRecordInterceptor`), conditional retry (`ConditionalRetryBehaviourHandler`), serde lookup (`SerdeRegistry`) and the Streams client supplier (`KafkaClientSupplier`, marked `@Secondary`) can be replaced.
- **Everything optional is switchable.** Admin client, health, metrics, Streams and the whole module have `enabled` properties.
- **Dependency hygiene.** `kafka/build.gradle` pins `jackson-core`, `lz4-java` and `snappy-java` above the versions `kafka-clients` brings in because of advisories.
- **OKafka compatibility.** `tests/okafka` runs the core against Oracle's OKafka client, which needs `kafka-clients` 3.9.x (`gradle/libs.versions.toml`).

## Directory layout

| Path | Contents |
|---|---|
| `kafka/src/main/java/io/micronaut/configuration/kafka/` | Core package; sub-packages `annotation`, `bind`, `config`, `processor`, `intercept`, `serde`, `seek`, `retry`, `scope`, `exceptions`, `health`, `metrics`, `admin`, `event`, `executor`, `convert` |
| `kafka-streams/src/main/java/io/micronaut/configuration/kafka/streams/` | Streams factory, config, interactive queries, events, health, metrics |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.kafka-*` |
| `src/main/docs/` | Documentation sources (referenced by the `docs` Gradle task in CI) |
| `.github/workflows/` | CI, release, snapshot, GraalVM and Python workflows |

See [Development](development.md) for build details and [Interfaces](interfaces.md) for the external surface.
