---
title: Development
summary: How to build, test, document, release and benchmark micronaut-data - Gradle commands, Docker/Test Resources requirement, CI workflows, TCK modules and version catalog.
order: 70
sources:
  - CONTRIBUTING.md
  - gradle.properties
  - settings.gradle
  - gradle/libs.versions.toml
  - .github/workflows/gradle.yml
  - README.md
---

# Development

## Build and test

| Task | Command |
|---|---|
| Full verification | `./gradlew check` (CI: `./gradlew check jacocoReport --no-daemon --continue`) |
| Docs guide | `./gradlew publishGuide` (alias `pG`), output `build/docs/index.html` |
| Docs with Javadoc | `./gradlew docs` |
| Checkstyle for one module | `./gradlew <module-name>:checkstyleMain` |
| Snapshot publishing | `./gradlew publishToSonatype` (CI on push) |

- Build plugins: `io.micronaut.build.shared.settings` (8.1.3) and internal plugin `io.micronaut.build.internal.data-module`; typesafe project accessors are enabled (`projects.micronautDataModel`).
- Dependency versions come from `gradle/libs.versions.toml` plus Micronaut catalogs imported in `settings.gradle` (`importMicronautCatalog(...)`). Micronaut core 5.2.12, platform 5.1.5, Jakarta Data 1.1.0-M4, Spring Data 4.1.1.
- `gradle.properties`: `org.gradle.caching=true`, daemon and parallel disabled.
- Tests need Docker (`CONTRIBUTING.md`); `data-jdbc` uses Micronaut Test Resources with PostgreSQL, MySQL, MariaDB, Oracle (Free/XE) and MS SQL Server containers. Azure Cosmos tests use `testcontainers-azure`.

## Test compatibility kits

`data-tck` (shared repositories, entities and services such as `TxBookService`), `data-document-tck`, and `jakarta-data-tck/{support,hibernate,jdbc,mongodb}` (runs the official Jakarta Data TCK, `jakarta.data:jakarta.data-tck`, against Hibernate, JDBC and MongoDB). Backend modules put `projects.micronautDataTck` on their test classpath. `jakarta-data-support-tck` and TCK modules are excluded from the BOM.

## Other source sets

- `doc-examples/*` - Java, Groovy, Kotlin (kapt and KSP) and Python samples per backend, included in the guide.
- `benchmarks/*` - JMH benchmarks for Micronaut Data JPA, JDBC, MongoDB and Spring Data equivalents.
- `test-suite-data-jdbc-sqlite`, `test-annotation-processor-java`.

## CI (`.github/workflows`)

| Workflow | Purpose |
|---|---|
| `gradle.yml` ("Java CI") | Build on GraalVM CE Java 25, `check`, Sonar, JUnit report, binary-compat report, snapshot publish and GitHub Pages docs on push; then calls `graalvm-latest.yml` for native tests |
| `graalvm-latest.yml`, `graalvm-dev.yml` | Native-image test runs |
| `release.yml`, `central-sync.yml`, `sonatype.yml`, `publish-snapshot.yml` | Release to Maven Central and snapshots |
| `sonar-pr.yml`, `oracle-test-pilot.yml`, `python.yml` | Static analysis, Oracle test pilot, Python samples |

Many workflow files are synced from `micronaut-project-template` (do not edit locally, per their header). Vulnerability audit scripts live in `.github/scripts`.

## Release

Per `README.md`: set `projectVersion` in `gradle.properties` to an unreleased semantic version, create a GitHub release with a tag starting with `v` (this checkout is `v5.2.5`), and monitor the Release workflow. Releases go to Maven Central.
