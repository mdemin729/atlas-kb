---
title: Development
summary: How to build, test, document and release micronaut-session with Gradle, plus the CI workflows.
order: 50
sources:
  - settings.gradle
  - gradle.properties
  - .github/workflows/gradle.yml
  - session/build.gradle.kts
---
# Development

## Build

- Gradle multi-project, root name `session-parent`, version `5.2.0` and group `io.micronaut.session` (`gradle.properties`). The `io.micronaut.build.shared.settings` plugin (8.1.2) and the convention plugins in `buildSrc` provide the build logic.
- Version catalogs are imported from Micronaut core, `micronaut-cache` and `micronaut-serde` (`settings.gradle`).
- Main commands: `./gradlew check` (tests, checkstyle, binary-compatibility checks) and `./gradlew docs`. These are the commands CI runs. Tests use JUnit 5 with `micronaut-test-junit5`. Some examples are in Groovy, Kotlin and Python.
- Tooling: `.sdkmanrc` pins the JDK. CI uses GraalVM with Java 25.

## CI (`.github/workflows`)

| Workflow | Purpose |
|---|---|
| `gradle.yml` | `./gradlew check jacocoReport`, optional Sonar, snapshot publish (`publishToSonatype docs`) on pushes, docs to GitHub Pages, then the `graalvm-latest.yml` native tests |
| `graalvm-latest.yml`, `graalvm-dev.yml` | Native-image test runs |
| `python.yml` | Python docs examples |
| `release.yml`, `sonatype.yml`, `central-sync.yml`, `publish-snapshot.yml` | Release and publishing |
| `sonar-pr.yml`, `update-gradle-wrapper.yml` | Static analysis, wrapper updates |

Many workflow files are synced from `micronaut-project-template` and should not be edited here.

## Documentation

The user guide is Asciidoc in `src/main/docs/guide` (`toc.yml` lists the pages). Code snippets come from `docs-examples/*`.
