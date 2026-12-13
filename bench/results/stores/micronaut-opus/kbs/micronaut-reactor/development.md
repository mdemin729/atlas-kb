---
title: Development, build and release
summary: How to build and test micronaut-reactor with Gradle, what the convention plugins and test projects do, the multi-language doc snippets, and the GitHub Actions CI and release pipeline.
order: 60
sources:
  - settings.gradle
  - gradle.properties
  - buildSrc/src/main/groovy
  - test-suite/build.gradle
  - test-suite-python/build.gradle
  - tests/micrometer-propagation/build.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
  - src/main/docs/guide/toc.yml
---

# Development, build and release

## Tooling

- Gradle wrapper (`gradle/wrapper/gradle-wrapper.properties`), build cache enabled (`org.gradle.caching=true`).
- Settings plugin `io.micronaut.build.shared.settings` 8.1.2 (`settings.gradle`) provides the Micronaut build conventions, version catalogs (`mn`, `mnTracing`, `mnSerde`, `mnRxjava3`, `mnValidation`, plus `mnTest`/`mnLogging` used in build files) and standardized `micronaut-*` project names.
- JDK: CI builds with GraalVM for Java 25 (`.github/workflows/gradle.yml`); test-suite projects set source/target compatibility to Java 25 (`io.micronaut.build.internal.reactor-test-suite.gradle`). The language level of the published modules is set by the shared Micronaut build plugin and is not visible in this repository.

## Convention plugins (`buildSrc`)

| Plugin id | Applied by | Does |
|---|---|---|
| `io.micronaut.build.internal.reactor-base` | all others | adds `mavenCentral()` |
| `io.micronaut.build.internal.reactor-module` | `reactor`, `reactor-http-client` | base + `io.micronaut.build.internal.module` (publishing, checks) |
| `io.micronaut.build.internal.reactor-docs` | `test-suite*` | JUnit Platform, prefer project modules |
| `io.micronaut.build.internal.reactor-test-suite` | `tests:*` | `io.micronaut.minimal.application` with the Micronaut platform version, JUnit Platform, Java 25 |

## Common commands

| Command | Purpose |
|---|---|
| `./gradlew check` | Compile and run all tests (CI also adds `jacocoReport`) |
| `./gradlew :micronaut-reactor-http-client:test` | Tests for one module (project path uses the standardized name; exact path not verified) |
| `./gradlew pythonCheck -Ppython-ci` | Python doc-example tests; skipped unless `python-ci` is set |
| `./gradlew docs` | Build the Asciidoc guide into `build/docs` |
| `./gradlew publishToMavenLocal` | Local install (standard Gradle task) |

## Test projects

- `reactor/` has no tests of its own in `src/test`; context propagation is tested in `tests/simple-propagation` (no Micrometer) and `tests/micrometer-propagation` (with `io.micrometer:context-propagation`), both Spock with an embedded Netty server.
- `reactor-http-client/src/test/groovy` holds the client specs.
- `test-suite` (Java), `test-suite-kotlin`, `test-suite-groovy`, `test-suite-python` each contain `Headline`, `HeadlineClient`, `HeadlineController` and a test. They feed the `snippet::io.micronaut.reactor.docs.HeadlineClient[...]` macro in `src/main/docs/guide/quickStart.adoc`. The Python suite uses `micronaut-inject-python` and sets `micronaut.python.pool.enabled=false` for tests.

## Documentation

The guide lives in `src/main/docs/guide/` with chapters listed in `toc.yml`: introduction, release history, breaking changes, quick start, Reactor context propagation, repository. CI publishes it to GitHub Pages (`gh-pages` branch).

## CI/CD (GitHub Actions)

The workflow files carry a header saying they are synced from `micronaut-projects/micronaut-project-template` and should be edited there.

| Workflow | Trigger | Does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR on `master`, `main`, `N.N.x` | `./gradlew check jacocoReport`, optional Sonar, test report, binary-compatibility reports; on push publishes snapshots (`publishToSonatype docs`) and docs to GitHub Pages; then calls `graalvm-latest.yml` |
| `python.yml` (Python CI) | same | Detects projects applying `io.micronaut.build.internal.python` and runs `pythonCheck -Ppython-ci` |
| `graalvm-latest.yml`, `graalvm-dev.yml` | called / scheduled | Native-image test matrix (details not inspected) |
| `release.yml` | GitHub release published | Vulnerability audit, pre-release, `publishToMavenCentral`, SLSA provenance, docs, post-release, attaches artifacts zip to the release |
| `publish-snapshot.yml`, `central-sync.yml`, `sonatype.yml`, `sonar-pr.yml` | various | Snapshot publishing, Maven Central sync, Sonar for PRs (details not inspected) |

Secrets referenced by the workflows (names only): `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_KEY_ID`, `GPG_PASSWORD`, `GPG_FILE`, `GH_TOKEN`, `GRADLE_ENTERPRISE_ACCESS_KEY`, `DEVELOCITY_PULL_REQUEST_ACCESS_KEY`, `SONAR_TOKEN`, `GH_TOKEN_PUBLIC_REPOS_READONLY`, `GH_USERNAME`, `MICRONAUT_BUILD_EMAIL`.

## Releasing

Per `README.md`: set `projectVersion` in `gradle.properties` to the unreleased version, create a GitHub release with a tag starting with `v`, and monitor the Release workflow. The README's mentions of JFrog OSS and JCenter are outdated; `release.yml` publishes to Maven Central.
