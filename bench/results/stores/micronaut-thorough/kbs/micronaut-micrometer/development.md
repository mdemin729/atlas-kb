---
title: Development
summary: How to build, test, version and release micronaut-micrometer: Gradle setup, convention plugins, version catalog, CI workflows and publishing.
order: 50
sources:
  - gradle.properties
  - settings.gradle
  - gradle/libs.versions.toml
  - .github/workflows/gradle.yml
  - buildSrc/build.gradle
  - README.md
---

# Development

## Build

- Gradle wrapper (`./gradlew`), `.sdkmanrc` pins the local JDK; CI uses GraalVM CE Java 25 (`.github/workflows/gradle.yml`).
- `settings.gradle` applies `io.micronaut.build.shared.settings` and imports the Micronaut catalogs (core, aws, cache, grpc, r2dbc, rxjava3, serde, sql, data, validation, reactor). Project names are standardised: module `micrometer-core` is published as `micronaut-micrometer-core`.
- Convention plugins in `buildSrc/src/main/groovy`: `io.micronaut.build.internal.micrometer-base`, `-module`, `-registry`, `-test-suite`.
- Versions live in `gradle/libs.versions.toml` (Micrometer `1.17.1`, micrometer-tracing `1.7.1`, Micronaut `5.2.15`). Renovate (`.github/renovate.json`) updates them.
- `gradle.properties` sets the project version (`6.1.2`), enables build cache and parallel execution.

Typical commands: `./gradlew check`, `./gradlew :micronaut-micrometer-core:test` (project path naming follows the standardised names; not verified), `./gradlew docs`.

## Tests

Modules use Micronaut Test with JUnit 5 (and Spock/Groovy tests for core). Root-level `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-python` projects are sources for the user guide snippets. `test-suite:micronaut-serialization` and `test-suite:test-observation-datasource` are integration suites.

## CI and release

| Workflow | Purpose |
|---|---|
| `gradle.yml` | `./gradlew check jacocoReport`, optional Sonar, then on push: `publishToSonatype docs` and GitHub Pages docs publish; then reuses `graalvm-latest.yml` and `python.yml`. |
| `graalvm-latest.yml`, `graalvm-dev.yml` | Native-image test runs. |
| `release.yml`, `sonatype.yml`, `central-sync.yml`, `publish-snapshot.yml` | Release and publishing to Maven Central / snapshots. |
| `sonar-pr.yml` | Static analysis for PRs. |

Workflows are synced from `micronaut-project-template` and should not be edited here. Release: set `projectVersion` in `gradle.properties`, create a GitHub release with a tag starting with `v` (README). Secrets used by CI are named, not stored (`SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `SONAR_TOKEN`, `GH_TOKEN`). A vulnerability audit runs via `.github/scripts/vulnerability-audit.sh`.

Code style is enforced by Checkstyle (`config/checkstyle`) and license headers (`config/HEADER`).
