---
title: Development
summary: How to build and test micronaut-kafka - Gradle multi-project layout, JDK 25/GraalVM, Testcontainers-based test suites (Java, Groovy, Kotlin, Python, OKafka), CI workflows and the release process.
order: 80
sources:
  - settings.gradle
  - gradle.properties
  - .sdkmanrc
  - buildSrc/src/main/groovy/io.micronaut.build.internal.kafka-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.internal.build.kafka-testsuite.gradle
  - tests/okafka/build.gradle
  - test-suite-python/build.gradle.kts
  - .github/workflows/gradle.yml
  - .github/workflows/release.yml
  - .github/workflows/publish-snapshot.yml
  - README.md
  - AGENTS.md
---

# Development

## Tooling

| Tool | Version / source |
|---|---|
| JDK | GraalVM `25.0.1-graal` (`.sdkmanrc`). CI uses Java 25 (`.github/workflows/gradle.yml`) |
| Build | Gradle wrapper (`./gradlew`) with the `io.micronaut.build.shared.settings` plugin `8.1.5` (`settings.gradle`) |
| Micronaut | core `5.2.22`, platform `5.2.5` (`gradle/libs.versions.toml`) |
| Kafka | `org.apache.kafka:kafka-clients` / `kafka-streams` `4.4.0` |
| Docker | Needed by the Testcontainers-based tests (Kafka, Oracle Database Free) |

Version catalogs for Micronaut core, cache, micrometer, reactor, serde and tracing are imported in `settings.gradle` (`importMicronautCatalog`). Convention plugins live in `buildSrc/`:

| Plugin | Applies to |
|---|---|
| `io.micronaut.build.internal.kafka-base` | Shared base |
| `io.micronaut.build.internal.kafka-module` | `kafka`, `kafka-streams`. Adds the `api` dependencies `micronaut-messaging` and `micronaut-json-core`, `compileOnly` management, Reactor, and the OSS Index audit settings |
| `io.micronaut.build.internal.kafka-tests` | `tests:tasks-sasl-plaintext` (an application with `mainClass = example.Application`) |
| `io.micronaut.internal.build.kafka-testsuite` | `test-suite*` projects. Depends on both library modules, serde-jackson, Reactor, Awaitility, JUnit 5 |

## Common commands

From `AGENTS.md` and the CI workflow:

```bash
./gradlew build                 # build everything
./gradlew check                 # tests and static checks (checkstyle, spotless license header)
./gradlew :micronaut-kafka:test # one module (project names are standardized with the micronaut- prefix)
./gradlew publishToMavenLocal   # install the artifacts locally
./gradlew docs                  # build the AsciiDoc guide from src/main/docs
```

`AGENTS.md` lists per-module tasks as `:kafka:test` / `:kafka-streams:test`. With `useStandardizedProjectNames=true` the projects are accessed as `projects.micronautKafka`, so the exact Gradle path may be `:micronaut-kafka:test`. This could not be confirmed without running Gradle.

## Test suites

| Project | What it tests |
|---|---|
| `kafka/src/test` | Unit and integration tests for the core module, mostly Groovy (only a few Java tests under `src/test/java`), against Testcontainers Kafka (`libs.testcontainers.kafka`). Documentation snippets live under `kafka/src/test/groovy/io/micronaut/configuration/kafka/docs` (`gradle.properties` `testskafka`) |
| `kafka-streams/src/test` | Streams tests with Testcontainers |
| `test-suite` (Java), `test-suite-groovy`, `test-suite-kotlin` | Language-specific examples that are included in the guide |
| `test-suite-python` | Python-language test sources compiled with Micronaut's Python support (`io.micronaut.build.internal.python`). CI runs `pythonCheck` in shards (`.github/workflows/python.yml`) |
| `test-suite-kafka-utils` | Shared Testcontainers Kafka helper |
| `tests:tasks-sasl-plaintext` | Sample application against SASL_PLAINTEXT Kafka |
| `tests:okafka` | The core module running on Oracle's OKafka client (`com.oracle.database.messaging:okafka`) against Oracle Database Free. It pins `kafka-clients` strictly to `3.9.2` because OKafka fails on the 4.x line (`gradle/libs.versions.toml`) |

The OKafka suite is the reason the consumer loop tolerates consumers that support neither `wakeup()` nor `paused()` (see [Kafka listeners](components/kafka-listener.md#the-poll-loop-consumerstate)).

## CI pipelines (`.github/workflows/`)

| Workflow | Trigger | Does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR to `main`, `master`, `N.N.x` | `./gradlew check jacocoReport`, optional Sonar quality gate, test report, binary-compatibility report, then docs to GitHub Pages on push. Afterwards it calls `graalvm-latest.yml` (native tests) and `python.yml` |
| `graalvm-latest.yml` | called by `gradle.yml` | Native-image test matrix on Java 25 |
| `graalvm-dev.yml` | schedule (Saturdays, gated to every other week) | Native tests against GraalVM dev builds |
| `python.yml` | called | Sharded `pythonCheck` |
| `publish-snapshot.yml` | daily | `./gradlew publishToSonatype` (snapshots) |
| `release.yml` | GitHub release | Vulnerability audit, `./gradlew publishToMavenCentral --publishing-type=AUTOMATIC`, provenance subjects, docs to GitHub Pages, post-release version bump |
| `central-sync.yml` | manual (`workflow_dispatch`) | Maven Central sync |
| `sonatype.yml` | pull request | Sonatype checks |
| `sonar-pr.yml` | manual (`workflow_dispatch`) | Sonar analysis for PRs |

The workflow files carry a header saying they are synced from `micronaut-project-template` and should not be edited directly.

## Release process

From `README.md`:

1. Set `projectVersion` in `gradle.properties`. It is currently `6.3.1`.
2. Create a GitHub release with a tag starting with `v`, for example `v6.3.1`.
3. The `Release` workflow publishes to Maven Central and updates the docs.

## Conventions worth knowing

- Every Java source starts with the Apache 2.0 header (`config/HEADER`, `config/spotless.license.java`). Checkstyle rules are in `config/checkstyle/`.
- Internal classes are marked `@Internal`, and most processor classes are package-private. Do not treat them as API.
- Binary compatibility is checked in CI, so public signatures change through deprecation. For example, `KafkaNewTopics(AdminClient, …)` is deprecated in favour of `KafkaNewTopics(Admin, …)` since 6.3.0.
- When adding a dependency with known CVEs in its transitive tree, follow the `constraints { … because(...) }` pattern in `kafka/build.gradle`.
