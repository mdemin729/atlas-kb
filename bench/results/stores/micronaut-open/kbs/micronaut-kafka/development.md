---
title: Development
summary: How micronaut-kafka is built, tested and released - Gradle modules, test suites, Testcontainers, CI workflows and key tool versions.
order: 70
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - .github/workflows/gradle.yml
  - buildSrc/build.gradle
  - README.md
---

# Development

## Build

- Gradle multi-project (`rootProject.name = 'kafka-parent'`, `settings.gradle`), using the shared plugin `io.micronaut.build.shared.settings` and importing the version catalogs of micronaut-core, cache, micrometer, reactor, serde and tracing.
- Convention plugins live in `buildSrc/src/main/groovy/` (`io.micronaut.build.internal.kafka-base`, `-module`, `-tests`, and `io.micronaut.internal.build.kafka-testsuite`).
- Key versions in `gradle/libs.versions.toml`: Micronaut `5.2.22`, `kafka-clients` / `kafka-streams` `4.4.0`, Micronaut Serde `3.2.6`, Micrometer `6.1.2`. The core module also forces `micronaut-platform` `5.2.5`.
- CI builds with GraalVM JDK 25 (`.github/workflows/gradle.yml`).
- Quality: Checkstyle (`config/checkstyle`), license header check (`config/HEADER`), Spotless, binary-compatibility reports, Sonar and JaCoCo.

Typical commands (CI uses the first): `./gradlew check jacocoReport`, `./gradlew docs`, `./gradlew :kafka:test`.

## Tests

- Tests start a real broker with Testcontainers (`libs.testcontainers.kafka`). CI sets `TESTCONTAINERS_RYUK_DISABLED=true`, so Docker is needed locally.
- `test-suite`, `test-suite-groovy`, `test-suite-kotlin` and `test-suite-python` cover other languages. Python tests run in `python.yml`.
- `test-suite-kafka-utils` holds shared test helpers.
- `tests/okafka` runs the core against Oracle Database (`testcontainers-oracle-free`) with the OKafka client. `tests/tasks-sasl-plaintext` is an SASL example excluded from the BOM.
- Native image tests run through `graalvm-latest.yml` and `graalvm-dev.yml`.

## CI and release

| Workflow | Purpose |
|---|---|
| `gradle.yml` | Build, check, Sonar, publish docs to GitHub Pages on push, then call the native and Python workflows |
| `publish-snapshot.yml` | Daily snapshot publish |
| `release.yml`, `sonatype.yml`, `central-sync.yml` | Release to Maven Central |
| `graalvm-*.yml`, `python.yml`, `sonar-pr.yml` | Native, Python and PR analysis |

Many workflow files are synced from `micronaut-project-template` and must not be edited here (see the warning in `gradle.yml`). A release means setting `projectVersion` in `gradle.properties` and creating a GitHub release with a `v` tag (`README.md`).

Contributor guidance for agents is in `AGENTS.md` and `CONTRIBUTING.md`; their content was not summarized here.
