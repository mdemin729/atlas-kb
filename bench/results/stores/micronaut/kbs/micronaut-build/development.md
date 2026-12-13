---
title: Development
summary: How to build, test, and release micronaut-build - Gradle commands, JDK 25 requirement, functional tests, CI workflows and publishing secrets.
order: 50
sources:
  - AGENTS.md
  - gradle.properties
  - .github/workflows/gradle.yml
  - .github/workflows/release.yml
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.gradle-plugin.gradle.kts
  - micronaut-gradle-plugins/build.gradle.kts
---

# Development

## Tooling

- Gradle wrapper (`./gradlew`), **JDK 25** (CI uses Temurin 25; plugin projects set source/target to 25).
- Version catalog: `gradle/libs.versions.toml`. When changing versions, also check the `versionsMap` entries in `micronaut-gradle-plugins/build.gradle.kts` that generate `DefaultVersions`.
- `gradle.properties` owns `projectVersion` (8.2.9), enables `org.gradle.caching` and `parallel`.

## Commands

| Goal | Command |
|---|---|
| Unit tests of the plugins | `./gradlew :micronaut-gradle-plugins:test` |
| Functional tests (fixtures under `src/functionalTest/gradle-projects/`) | `./gradlew :micronaut-gradle-plugins:functionalTest` |
| Kotlin plugin tests | `./gradlew :micronaut-kotlin-build-plugins:test` |
| Everything CI runs | `./gradlew check` |
| Publish to local `build/repo` | `./gradlew publish` (repository `Build`) |

Docs-only changes: `git diff --check` (`AGENTS.md`).

## CI

- `.github/workflows/gradle.yml` ("Java CI"): on push/PR to `master` and `N.N.x` branches runs `./gradlew check`, publishes a JUnit report, and on push runs `./gradlew publish` with Sonatype and GPG secrets (the key file arrives base64-encoded in `GPG_FILE` and is written to `secring.gpg`).
- `.github/workflows/release.yml`: on a published GitHub release runs the `micronaut-projects/github-actions` pre-release action, `./gradlew publishToSonatype closeAndReleaseSonatypeStagingRepository`, then the post-release action.
- `.github/workflows/update-gradle-wrapper.yml` keeps the wrapper current; Renovate is configured in `.github/renovate.json`.

## Signing and publishing rules

Signing (`signing` plugin, keys from `GPG_KEY_ID`/`GPG_PASSWORD`) is skipped for `-SNAPSHOT` versions or `-PskipSigning`. Publication `pluginMaven` uses group `io.micronaut.build.internal` and artifact id equal to the project name. Treat changes to coordinates, plugin IDs, generated default versions or doc templates as release-impacting and add targeted tests (`AGENTS.md`).

## Testing notes

- Plugin tests use Spock on Groovy 4 (matching Gradle), while the plugins configure Groovy 5 Spock for consumers.
- Tests for BOM/catalog behaviour belong in `src/test/groovy/io/micronaut/build/catalogs/` or fixtures; docs macro tests in `src/test/groovy/io/micronaut/docs/`.
- Fixtures must not depend on machine state beyond the environment variables the harness declares.
- Avoid network access during configuration; do downloads in tasks or build services.
