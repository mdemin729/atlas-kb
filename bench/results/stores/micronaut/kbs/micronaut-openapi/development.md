---
title: Development, build and CI
summary: How to build, test and release micronaut-openapi - Gradle layout, JDK, test suites, CI workflows and publishing.
order: 60
sources:
  - build.gradle.kts
  - settings.gradle.kts
  - gradle.properties
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - README.md
  - .sdkmanrc
---

# Development, build and CI

## Build

- Gradle multi-project; root `rootProject.name = "openapi-parent"`, settings plugin `io.micronaut.build.shared.settings` 8.1.5, standardized project names (`openapi` becomes `micronaut-openapi`), typesafe project accessors (`projects.micronautOpenapiCommon`).
- Version catalogs of Micronaut core, security, views, serde, rxjava3, reactor, groovy, validation, data, kotlin, session, jaxrs, grpc and spring are imported in `settings.gradle.kts`.
- Convention plugins in `buildSrc/src/main/kotlin/io.micronaut.build.internal.openapi-*.gradle.kts` (module, simple-module, example-{java,groovy,kotlin,python}, generator test suites).
- JDK: CI uses GraalVM CE 25 (`gradle.yml`); the exact local JDK is pinned in `.sdkmanrc`.
- Commands (standard Gradle, from CI): `./gradlew check`, `./gradlew :openapi:test` for one module, `./gradlew docs`. Processor tests run in parallel with 2 GB heap (`openapi/build.gradle.kts`).
- `downloadResources` (module `openapi`) fetches Swagger UI, openapi-explorer, ReDoc, RapiDoc, RapiPDF and Scalar bundles from `cdn.jsdelivr.net`, so network access is needed on first build.

## Tests

- `openapi`: in-process compilation tests for Java, Kotlin and Groovy (`micronaut-inject-*-test`).
- `openapi-generator`: unit tests plus `testFixtures`.
- `test-suite-*`: generate code with `OpenApiGeneratorTask` then compile/run (Java, Kotlin KAPT/KSP, Spring, JAX-RS).
- `docs-examples:*`: documentation snippets as runnable apps, including Python variants (`example-python`) tested by `python.yml` on GraalVM; Python tests run only when the `python-ci` Gradle property is set.

## CI (`.github/workflows`, synced from `micronaut-project-template`)

| Workflow | Purpose |
|---|---|
| `gradle.yml` (Java CI) | `./gradlew check jacocoReport`, Sonar, junit report, binary-compat report, snapshot publish (`publishToSonatype docs`) and GitHub Pages docs on push; then calls `graalvm-latest.yml` and `python.yml` |
| `graalvm-latest.yml`, `graalvm-dev.yml` | Native-image test runs |
| `release.yml`, `central-sync.yml`, `sonatype.yml`, `publish-snapshot.yml` | Releasing to Maven Central |
| `sonar-pr.yml` | Sonar for PRs |

Secrets used (names only): `SONAR_TOKEN`, `GRADLE_ENTERPRISE_ACCESS_KEY`, `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GH_TOKEN`.

## Release

Publish the drafted GitHub release with a tag starting with `v` (e.g. `v7.3.2`); the Release workflow publishes to Maven Central (`README.md`, `MAINTAINING.md`). Snapshots go to Sonatype snapshots.
