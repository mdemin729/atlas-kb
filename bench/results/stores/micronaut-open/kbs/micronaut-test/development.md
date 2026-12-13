---
title: Development and release
summary: How to build and test Micronaut Test with Gradle, module/test layout, CI workflows, native tests and the release pipeline.
order: 70
sources:
  - settings.gradle
  - gradle.properties
  - build.gradle
  - buildSrc/build.gradle
  - .github/workflows/gradle.yml
  - README.md
  - MAINTAINING.md
---

# Development and release

## Build

- Gradle wrapper (`gradlew`), Groovy DSL (some modules use `.kts`). Root project `test-parent`; version `5.2.0`, group `io.micronaut.test` (`gradle.properties`).
- Settings plugin `io.micronaut.build.shared.settings` (8.1.2) with `useStandardizedProjectNames = true` (so `test-core` becomes `micronaut-test-core`) and imported version catalogs from micronaut core, data, serde, spring, sql, r2dbc, reactor, hibernate-validator. `gradle/libs.versions.toml` holds the module's own versions.
- Convention plugins in `buildSrc/src/main/groovy/`: `io.micronaut.build.internal.micronaut-test-module` (library modules) and `...micronaut-test-suite` (integration suites).
- Modules: `test-bom`, `test-core`, `test-spock`, `test-junit5`, `test-kotest5`, `test-netty-leak`, `test-rest-assured`, `test-suite-sql-r2dbc`, `test-suite-at-sql-jpa`, `test-suite-python`, `test-type-pollution`.
- Docs: Asciidoc guide in `src/main/docs/guide` (`toc.yml`), built with the `docs` task and published to GitHub Pages.
- Quality: Checkstyle (`config/checkstyle`), license header (`config/HEADER`), Spotless, Sonar, Jacoco, binary-compatibility checks (enabled per module).
- Common commands: `./gradlew check`, `./gradlew :micronaut-test-junit5:test`, `./gradlew docs`, `./gradlew :micronaut-test-junit5:nativeTest`.

## CI (`.github/workflows/`)

| Workflow | Role |
|---|---|
| `gradle.yml` | Java CI on push/PR to `master`, `main`, `N.N.x`: GraalVM JDK 25, `./gradlew check jacocoReport`, optional Sonar, snapshot publish (`publishToSonatype docs`) and GitHub Pages docs on push; then calls `graalvm-latest.yml`. |
| `graalvm-latest.yml`, `graalvm-dev.yml` | Native-image test matrices. |
| `python.yml` | Python test-suite. |
| `publish-snapshot.yml`, `sonatype.yml`, `central-sync.yml`, `release.yml` | Publishing and release to Maven Central. |
| `sonar-pr.yml`, `update-gradle-wrapper.yml` | Static analysis for PRs, wrapper updates. |

`gradle.yml` states it is synced from `micronaut-projects/micronaut-project-template`; edit there, not here. Renovate (`.github/renovate.json`) manages dependency updates.

## Using the library (documented pitfalls)

The test source set needs the Micronaut annotation processor (`testAnnotationProcessor(mn.micronaut.inject.java)`, `kaptTest`/`kspTest` for Kotlin, `micronaut-inject-groovy` for Groovy); otherwise tests are disabled or fail with `MISCONFIGURED_MESSAGE`.

## Release

Per `README.md`: update the draft GitHub release and monitor the Release workflow; artifacts go to Maven Central, snapshots to Sonatype. See `MAINTAINING.md` for maintainer notes.
