---
title: Development
summary: Build, test, docs and release workflow for micronaut-discovery-client - Gradle with Micronaut build plugins, Java 25 CI on GraalVM, Sonatype publishing.
order: 60
sources:
  - settings.gradle
  - gradle.properties
  - .github/workflows/gradle.yml
  - buildSrc/build.gradle
  - README.md
---
# Development

## Build

- Gradle wrapper; settings plugin `io.micronaut.build.shared.settings` 8.1.4 imports the Micronaut, serde, reactor and validation version catalogs (`settings.gradle`). Convention plugins live in `buildSrc/src/main/groovy/io.micronaut.build.internal.discovery-client-*.gradle`.
- `./gradlew check` runs tests, Checkstyle (`config/checkstyle`), Spotless (license header `config/HEADER`) and binary-compatibility checks (`config/accepted-api-changes.json` lists accepted breaks).
- Tests use Spock; Vault tests use Testcontainers (`testcontainers.vault`), so Docker is needed. Consul suites live in `test-suite-consul-*`.
- Docs: `./gradlew docs` builds the Asciidoc guide from `src/main/docs/guide`.

## CI (`.github/workflows`)

| Workflow | Purpose |
|---|---|
| `gradle.yml` | Java 25 on GraalVM: `./gradlew check jacocoReport`, Sonar, snapshot publish (`publishToSonatype docs`) and GitHub Pages docs on pushes |
| `graalvm-latest.yml`, `graalvm-dev.yml` | Native-image test runs |
| `python.yml` | Python docs test suite |
| `release.yml`, `sonatype.yml`, `central-sync.yml` | Release and Maven Central sync |
| `sonar-pr.yml` | PR static analysis |

Most workflow files are synced from `micronaut-project-template` and should not be edited here.

## Release

Publish the draft GitHub release with a tag starting with `v`; the Release workflow does the rest (`README.md`). Required secrets include Sonatype credentials and Develocity keys (names only).
