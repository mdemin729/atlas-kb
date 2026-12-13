---
title: Development
summary: How to build, test and release micronaut-validation: Gradle modules, test suites (including the Jakarta TCK), CI workflows and release process.
order: 50
sources:
  - settings.gradle
  - gradle.properties
  - .github/workflows/gradle.yml
  - tests/jakarta-validation-tck/build.gradle
  - README.md
---

# Development

## Build

- Gradle wrapper (`./gradlew`), version `5.2.1` (`gradle.properties`), group `io.micronaut.validation`. Settings plugin `io.micronaut.build.shared.settings` 8.1.2 and imported catalogs from Micronaut core, reactor, rxjava3 and kotlin (`settings.gradle`).
- CI uses GraalVM JDK 25 (`.github/workflows/gradle.yml`); `.sdkmanrc` pins a local JDK.
- Checkstyle (`config/checkstyle`), Spotless license headers (`config/spotless.license.java`), binary compatibility reports, JMH benchmarks in `validation` (`jmh` plugin).
- Convention plugins in `buildSrc`: `validation-base`, `validation-module`, `validation-test-suite`.

## Test

| Task / module | What it runs |
|---|---|
| `./gradlew check` | All modules' tests plus checks (CI command, with `jacocoReport`) |
| `validation` tests | Unit tests with the processor as annotation processor |
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-python` | End-to-end tests in each language; Python suite sets `micronaut.python.pool.enabled=false` |
| `:tests:jakarta-validation-tck:test` | Jakarta Validation TCK 3.0.1 via TestNG suites `tck-tests.xml`, with `tck-methods.xml` split into `methodsTest2` to avoid flaky class loading; provider is `io.micronaut.validation.tck.runtime.TckValidationProvider` |

## CI and release

- `gradle.yml` (Java CI): build + `check`, Sonar, publish snapshots to Sonatype and docs to GitHub Pages on pushes; then `graalvm-latest.yml` native tests. Workflows are synced from `micronaut-project-template`, don't edit them here.
- Other workflows: `release.yml`, `central-sync.yml`, `sonatype.yml`, `publish-snapshot.yml`, `python.yml`, `graalvm-dev.yml`, `update-gradle-wrapper.yml`.
- Release: publish the draft GitHub release with a tag starting with `v`; then run the Maven Central Sync workflow (`README.md`).
- Docs: Asciidoc guide in `src/main/docs/guide`, published to micronaut-projects.github.io/micronaut-validation.
