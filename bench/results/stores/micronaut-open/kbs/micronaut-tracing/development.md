---
title: Development
summary: How to build, test, document, and release micronaut-tracing: Gradle commands, CI workflows, JDK and tooling requirements.
order: 50
sources:
  - .github/workflows/gradle.yml
  - settings.gradle
  - buildSrc/build.gradle
  - README.md
  - .sdkmanrc
---

# Development

- **Build tool:** Gradle wrapper (`./gradlew`), with the `io.micronaut.build.shared.settings` plugin and convention plugins in `buildSrc/src/main/groovy/io.micronaut.build.internal.tracing-*.gradle`.
- **Full check:** `./gradlew check jacocoReport` (what CI runs). Checkstyle config is in `config/checkstyle`; binary compatibility reports are produced and accepted differences are listed in `config/accepted-api-changes.json`.
- **Docs:** `./gradlew docs`; guide sources in `src/main/docs/guide`, published to GitHub Pages by CI.
- **Tests:** per-module tests plus `test-suite-java`, `-kotlin`, `-groovy`, `-python` and `tests:kotlin-tests`. Kafka tests use Testcontainers (`TESTCONTAINERS_RYUK_DISABLED` set in CI), so Docker is needed.
- **CI** (`.github/workflows/gradle.yml`, "Java CI", synced from micronaut-project-template): GraalVM CE JDK 25, build + check, optional Sonar, publish snapshots to Sonatype and docs on pushes, then native-image tests via `graalvm-latest.yml`. Other workflows: `release.yml`, `central-sync.yml`, `publish-snapshot.yml`, `graalvm-dev.yml`, `python.yml`.
- **Release:** publish the draft GitHub release with a tag starting with `v`; the Release workflow publishes, then the Maven Central sync workflow is triggered (README).
- **Dependency updates:** Renovate (`.github/renovate.json`); versions in `gradle/libs.versions.toml`.
