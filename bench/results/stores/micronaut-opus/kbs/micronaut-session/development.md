---
title: Development
summary: How to build and test micronaut-session with Gradle, what each subproject tests (unit, docs examples incl. Python, GraalVM native), and the GitHub Actions CI, snapshot and release pipeline.
order: 80
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - session/build.gradle.kts
  - buildSrc/src/main/groovy
  - test-suite-graal/build.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
---

# Development

## Tooling

- **Gradle wrapper** (`gradlew`), with the Micronaut shared build plugins: `io.micronaut.build.shared.settings` 8.1.2 in `settings.gradle`, and `io.micronaut.build.internal.parent` / `module` / `bom` / `python` / `kotlin-kapt` applied through `buildSrc` convention plugins.
- **JDK**: CI uses GraalVM for Java 25 (`.github/workflows/gradle.yml`). The minimum Java version for consumers is set by the Micronaut build plugins and is not stated in this repository.
- **Dependency versions** come from imported Micronaut catalogs: core `5.2.3`, cache `6.1.1`, serde `3.1.1`, logging `2.0.0` (`gradle/libs.versions.toml`, `settings.gradle`).
- Project version and group: `projectVersion=5.2.0`, `projectGroup=io.micronaut.session` (`gradle.properties`).

## Subprojects and what they test

| Project | Convention plugin | Tests |
|---|---|---|
| `session` | `io.micronaut.build.internal.session-module` | Spock specs in `session/src/test/groovy` and JUnit 5 tests in `session/src/test/java` (filter API, disabled filter, regex pattern, context path, malformed cookie, event listeners, binding, WebSocket, locale) |
| `docs-examples:example-java` / `-groovy` / `-kotlin` | `io.micronaut.build.internal.session-examples` | `ShoppingController` + `ShoppingControllerSpec` per language; the guide includes their tagged snippets |
| `docs-examples:example-python` | `io.micronaut.build.internal.session-python-examples` | Python version of the example; runs only with `-Ppython-ci` via `pythonCheck` |
| `test-suite-graal` | `org.graalvm.buildtools.native` | `HomeControllerTest` run as a native-image test, with the GraalVM metadata repository enabled |
| `session-bom` | `io.micronaut.build.internal.bom` | — |

## Common commands

| Goal | Command |
|---|---|
| Build and run JVM tests | `./gradlew check` |
| Coverage report | `./gradlew jacocoReport` |
| Python example tests | `./gradlew pythonCheck -Ppython-ci` |
| Build the user guide | `./gradlew docs` |

The native test task names are produced by the shared `micronaut-projects/github-actions/graalvm/build-matrix` action in `.github/workflows/graalvm-latest.yml`; the exact task name is not spelled out in this repository.

## CI workflows (`.github/workflows/`)

Most workflow files carry a header saying they are synced from `micronaut-project-template` and should not be edited here.

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR to `master`, `main`, `N.N.x` | `check jacocoReport`, Sonar with quality gate, JUnit report, binary-compatibility report upload; on push also `publishToSonatype docs` and deploys `build/docs` to `gh-pages`; then calls `graalvm-latest.yml` |
| `graalvm-latest.yml`, `graalvm-dev.yml` | called / scheduled | Native-image test matrix |
| `python.yml` (Python CI) | push / PR | `pythonCheck -Ppython-ci` if any project applies `io.micronaut.build.internal.python` |
| `sonar-pr.yml` | PR | Sonar analysis for pull requests |
| `publish-snapshot.yml` | — | `publishToSonatype` |
| `release.yml` | GitHub release published | `publishToMavenCentral --publishing-type=AUTOMATIC`, then `docs` |
| `central-sync.yml` | manual | `publishToSonatype closeAndReleaseSonatypeStagingRepository` |
| `sonatype.yml` | — | Vulnerability audit |
| `update-gradle-wrapper.yml` | — | Bumps the Gradle wrapper |

Secrets are referenced by name only (Sonatype, Develocity, Sonar, GitHub tokens); their values live in GitHub repository settings.

## Releasing

Per `README.md`: publish the draft GitHub release with a tag starting with `v` (e.g. `v5.2.0`), watch the Release workflow, and if needed run Maven Central Sync. The latest commit at this revision is the automated `[skip ci] Release v5.2.0`.

## Documentation

The user guide is AsciiDoc under `src/main/docs/guide/` (table of contents in `toc.yml`). Configuration property tables are generated from `@ConfigurationProperties` classes (e.g. `sessionFilter.adoc` includes the generated `HttpSessionFilterConfigurationProperties.adoc`). Code snippets are pulled from `docs-examples/example-*` via `snippet::` macros.

## Repository conventions for assistants

The repository contains agent instruction files (`.agents/skills/`, `.clinerules/`, `.github/instructions/`) describing coding, docs and Gradle conventions for Micronaut modules. They are guidance for contributors, not runtime behaviour.
