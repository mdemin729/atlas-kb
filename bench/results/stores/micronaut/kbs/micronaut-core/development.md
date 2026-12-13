---
title: Development, build and CI
summary: How to build, test and document micronaut-core with Gradle, the CI pipeline (Java 25 GraalVM, Sonar, native and Python jobs) and release workflows.
order: 90
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - .github/workflows/gradle.yml
  - gradle/libs.versions.toml
  - .sdkmanrc
---

# Development, build and CI

## Build

- Gradle wrapper: `./gradlew publishToMavenLocal` builds and installs (README). `./gradlew docs` builds documentation into `build/docs/index.html`.
- Settings plugin `io.micronaut.build.shared.settings` 8.2.5; convention plugins such as `io.micronaut.build.internal.convention-library` are applied per module. Type-safe project accessors are enabled (`projects.micronautInject`).
- Versions: catalog `gradle/libs.versions.toml` (Netty 4.2.21.Final, Reactor 3.8.8, Jackson 3.3.0, Kotlin 2.4.21, GraalPy 25.6.5.1, Groovy 5.1.3).
- Test frameworks: JUnit 5 and Spock; `micronaut-test` for integration. Test suites with GraalVM native image are in `test-suite-*-graalvm`.
- Binary compatibility is checked and reports are uploaded by CI.

## CI (`.github/workflows/gradle.yml`)

Triggers on pushes to `master`, `main`, `N.N.x` and on non-draft PRs. Job `build` uses GraalVM CE Java 25 and runs `./gradlew check jacocoReport --no-daemon --continue`, then Sonar (quality gate), publishes test reports, builds docs on pushes and deploys them to `micronaut-projects/micronaut-docs` (gh-pages). Jobs `native` (`graalvm-latest.yml`) and `python` (`python.yml`) run afterwards; `ci-passed` is the aggregate required check. Other workflows: `graalvm-dev`, `corretto`, `crema`, `publish-snapshot` (daily snapshots), `release`, `sonatype`, `central-sync`, `qodana`, `risk-tier`, `review-policy`. Secrets are referenced by name only (e.g. `SONAR_TOKEN`, `GRADLE_ENTERPRISE_ACCESS_KEY`); the workflows are synced from `micronaut-project-template`, so edit them there.

## Contributing

See `CONTRIBUTING.md`, `MAINTAINING.md`, `RELEASE.adoc`, `GRAAL.md`. Project is licensed per `LICENSE`.
