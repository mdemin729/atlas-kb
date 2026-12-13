---
title: Development and CI
summary: How to build, test and release Micronaut SQL: Gradle layout, convention plugins, test projects needing databases, CI workflows and publishing.
order: 70
sources:
  - settings.gradle
  - gradle.properties
  - .github/workflows/gradle.yml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.sql-module.gradle
  - MAINTAINING.md
---

# Development and CI

## Build

- Gradle multi-project; settings plugin `io.micronaut.build.shared.settings` 8.1.3 imports the Micronaut version catalogs (core, data, cache, micrometer, reactor, r2dbc, serde, spring, test-resources, validation) (`settings.gradle`). Project accessors are typed (`projects.micronautJdbc`).
- Library modules apply `io.micronaut.build.internal.sql-module` (`buildSrc/`), which sets the parent module id, pins the H2 version for tests, and configures OSS Index audit excludes.
- `gradle.properties`: `projectVersion=7.2.1`, `projectGroup=io.micronaut.sql`, build cache on.
- CI builds with GraalVM CE, Java 25. Common commands: `./gradlew check`, `./gradlew docs`, `./gradlew publishToSonatype`.

## Tests

Unit tests live in each module; integration tests are separate projects under `tests/` (one per database: H2, MariaDB, MySQL, MSSQL, Oracle, Postgres; plus pool, jOOQ, MyBatis, native Vert.x). They use Testcontainers (CI sets `TESTCONTAINERS_RYUK_DISABLED`), so Docker is needed locally. `jooq` and `jdbi` also have a `txTest` source set wired into `check`. Binary compatibility is checked (reports uploaded in CI; accepted breaks in `config/accepted-api-changes.json`). Checkstyle config is in `config/checkstyle`.

## CI workflows (`.github/workflows`)

| Workflow | Purpose |
|---|---|
| `gradle.yml` | Build and `check` on push/PR, Sonar, snapshot publish and docs to GitHub Pages on branch push, then calls `graalvm-latest.yml` native tests |
| `graalvm-latest.yml`, `graalvm-dev.yml` | Native-image test runs |
| `release.yml`, `central-sync.yml`, `sonatype.yml`, `publish-snapshot.yml` | Releasing and publishing to Maven Central / Sonatype |
| `sonar-pr.yml`, `python.yml` | Sonar for PRs; the Python test suite |

Most workflow files are synced from `micronaut-project-template` and should not be edited here (header comment in `gradle.yml`). Releases are cut by creating a GitHub release with a `v`-prefixed tag (`README.md`, `MAINTAINING.md`).
