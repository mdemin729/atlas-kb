---
title: Development
summary: Build, test and CI workflow for micronaut-cache - Gradle modules, test suites, GitHub Actions jobs, publishing.
order: 60
sources:
  - settings.gradle
  - build.gradle
  - buildSrc/build.gradle
  - .github/workflows/gradle.yml
  - gradle.properties
---

# Development

## Build

- Gradle multi-project (`settings.gradle`, root name `cache-parent`) using the `io.micronaut.build.shared.settings` plugin (8.1.4), type-safe project accessors, and imported Micronaut version catalogs (data, flyway, micrometer, serde, sql, test-resources, validation).
- Convention plugins in `buildSrc/src/main/groovy`: `io.micronaut.build.internal.cache-base`, `cache-module`, `cache-test-suite`, `cache-test-suite-kotlin`.
- Dependency versions: `gradle/libs.versions.toml`. Java toolchain pinned via `.sdkmanrc`; CI uses GraalVM JDK 25.
- Commands: `./gradlew check` runs tests; `./gradlew docs` builds the guide from `src/main/docs/guide`.

## Tests

- Module unit tests plus `cache-tck`.
- `test-suite-caffeine-{java,groovy,kotlin,python,native}` and `test-suite-hazelcast-{java,groovy,kotlin,python}` back the documentation snippets.
- Oracle and Infinispan/Hazelcast tests likely use Testcontainers / test-resources (CI sets `TESTCONTAINERS_RYUK_DISABLED`); specifics not determined.

## CI (`.github/workflows/`)

| Workflow | Purpose |
|---|---|
| `gradle.yml` | `./gradlew check jacocoReport`, Sonar, JUnit report, binary-compat reports, snapshot publish to Sonatype and docs to GitHub Pages on push; then calls native and Python workflows |
| `graalvm-latest.yml`, `graalvm-dev.yml` | native image tests |
| `python.yml` | Python test suites |
| `release.yml`, `central-sync.yml`, `sonatype.yml`, `publish-snapshot.yml` | release and publishing |
| `sonar-pr.yml` | PR static analysis |

Workflow files are synced from `micronaut-project-template`; edit them there. Release commits look like `[skip ci] Release v6.2.0`.
