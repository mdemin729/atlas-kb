---
title: Development
summary: How micronaut-redis is built, tested (Testcontainers, GraalVM native), checked for binary compatibility and released, with versions of the main dependencies.
order: 60
sources:
  - settings.gradle
  - gradle/libs.versions.toml
  - .github/workflows/gradle.yml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.redis-module.gradle
---

# Development

## Build

- Gradle multi-project; root name `redis-parent` (`settings.gradle`). It uses the `io.micronaut.build.shared.settings` plugin (8.1.3) and imports the Micronaut, cache, micrometer, serde and session version catalogs.
- Convention plugins live in `buildSrc/src/main/groovy` (`io.micronaut.build.internal.redis-module`, `...redis-native-tests`, docs-examples conventions for Java, Groovy, Kotlin and Python).
- Versions (`gradle/libs.versions.toml`): Lettuce 7.6.0.RELEASE, Micronaut 5.2.9, micronaut-cache 6.1.1, micronaut-session 5.1.0, micronaut-serde 3.1.1, micronaut-micrometer 6.0.2.
- CI uses Java 25 with GraalVM. `.sdkmanrc` pins the local toolchain (its contents were not read).
- Main command, as CI runs it: `./gradlew check jacocoReport --no-daemon --continue`.

## Tests

Tests need a Redis server. They use Testcontainers (`org.testcontainers:testcontainers`), with helper classes `RedisContainerUtils`, `RedisClusterContainerUtils` and `RedisReplicaContainerUtils` under `src/test/java/io/micronaut/redis/test`. Docker is therefore required. CI sets `TESTCONTAINERS_RYUK_DISABLED=true`. Most tests are Spock/Groovy. The `docs-examples` projects double as tests for the documentation snippets. Native-image tests run through `.github/workflows/graalvm-latest.yml` after the build job, unless the Sonar quality gate failed.

## CI and release

Workflows in `.github/workflows` are synced from `micronaut-project-template` and should not be edited here.

| Workflow | Purpose |
|---|---|
| `gradle.yml` | Build, test, Sonar, binary-compat reports, snapshot publish (`publishToSonatype docs`), docs to GitHub Pages on branch pushes |
| `graalvm-latest.yml`, `graalvm-dev.yml` | Native-image tests |
| `release.yml`, `central-sync.yml`, `sonatype.yml`, `publish-snapshot.yml` | Release and publication to Maven Central and Sonatype |
| `python.yml`, `sonar-pr.yml` | Python docs examples and PR static analysis |

Required CI secrets are named in the workflows: `SONAR_TOKEN`, `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GRADLE_ENTERPRISE_ACCESS_KEY`, `GH_TOKEN`.

Binary compatibility is checked for core, cache and session (baseline 7.0.0). Accepted breaks are recorded in `config/accepted-api-changes.json`. Checkstyle config is in `config/checkstyle`, and licence headers are enforced by Spotless (`config/spotless.license.java`).
