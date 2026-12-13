---
title: Development, testing and release
summary: How to build and test micronaut-sql with Gradle (Java 25/GraalVM), how the database integration test applications and multi-language doc samples are organized, and what the GitHub Actions CI and release workflows do.
order: 90
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - .sdkmanrc
  - buildSrc/src/main/groovy/io.micronaut.build.internal.sql-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.test-application.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.testing-base.gradle
  - tests/hibernate/hibernate-postgres/build.gradle
  - test-suite-python/build.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/graalvm-latest.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
---

# Development, testing and release

## Tooling

| Tool | Version / source |
|---|---|
| JDK | `java=25.0.1-graal` in `.sdkmanrc`; CI uses GraalVM for Java 25 |
| Gradle | Wrapper in the repo; settings plugin `io.micronaut.build.shared.settings` 8.1.3 (`settings.gradle`) |
| Dependency versions | `gradle/libs.versions.toml` plus imported Micronaut catalogs (`mn`, `mnData`, `mnMicrometer`, `mnReactor`, `mnR2dbc`, `mnSerde`, `mnSpring`, `mnTestResources`, `mnValidation`, `mnCache`) |
| Containers | Docker is needed for Testcontainers / Micronaut Test Resources in DB-specific tests |

Project version and group live in `gradle.properties` (`projectVersion=7.2.1`, `projectGroup=io.micronaut.sql`).

## Building and testing

```bash
./gradlew check              # compile, unit tests, checkstyle, binary-compatibility checks
./gradlew check jacocoReport # what CI runs
./gradlew :micronaut-jdbc-hikari:test   # one module (standardized project names)
./gradlew docs               # Asciidoc guide from src/main/docs/guide
```

Project paths use standardized names (`projects.micronautJdbc`, `projects.micronautTests.micronautHibernate...`), so the Gradle path for directory `jdbc-hikari` is `:micronaut-jdbc-hikari`. The exact naming is applied by the shared settings plugin and not spelled out in this repository.

### Convention plugins (`buildSrc/src/main/groovy`)

| Plugin | Applied to | Does |
|---|---|---|
| `io.micronaut.build.internal.sql-module` | Every published module | Micronaut module conventions; excludes H2 from OSS Index audit; passes `h2.version` to tests |
| `io.micronaut.build.internal.sql-base` | All | `mavenCentral()`, `micronaut-serde-jackson` for tests |
| `io.micronaut.build.internal.test-application` | `tests/*` apps | `io.micronaut.application` + `io.micronaut.test-resources` (client timeout 180 s), Netty runtime, JUnit, main class `example.Application`, GraalVM native config |
| `io.micronaut.build.internal.test-application-hibernate` | `tests/hibernate/*` | test-application plus Hibernate setup |
| `io.micronaut.build.internal.sql-test-suite` | `test-suite*` | Doc sample suites |
| `io.micronaut.build.internal.testing-base` | test apps | `java`, `jacoco`, `testExamples` task |

### Test layout

- **Module unit tests** in each module's `src/test` (mostly Spock/Groovy, JUnit for `mybatis` and `jdbc-sqlite`). Most use H2 in memory and often `micronaut-jdbc-tomcat` as the runtime pool.
- **`txTest` source sets** in `jooq` and `jdbi` test the Micronaut Data transaction bridges; `check` depends on them.
- **Database integration apps** under `tests/`: shared code in `tests/common*`, then one app per database/pool combination (e.g. `tests/hibernate/hibernate-postgres` uses `micronaut-jdbc-tomcat` + PostgreSQL driver and Test Resources module `JDBC_POSTGRESQL`). Covered: Hibernate on H2, MariaDB, MySQL, SQL Server, Oracle, Postgres; Hibernate Reactive on SQL Server, MySQL, Oracle, Postgres; jOOQ on JDBC and R2DBC Postgres; UCP on Oracle and SQLite; DBCP on Postgres; Hikari on H2 and SQLite; Tomcat on MySQL; Vert.x Pg native; MyBatis in Java, Groovy, Kotlin and Python.
- **Documentation samples** in `test-suite` (Java), `test-suite-groovy`, `test-suite-kotlin`, `test-suite-python`; included in the guide via `snippet::` macros.
- **Oracle JDBC extensions** in `test-suite-ojdbc-extensions*` (password provider fixture configured through `datasources.*.data-source-properties`).

Python test suites run only with `-Ppython-ci` (`./gradlew pythonCheck -Ppython-ci`), per `.github/workflows/python.yml`.

## CI (GitHub Actions)

| Workflow | Trigger | Does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR to `master`, `main`, `N.N.x` | `./gradlew check jacocoReport`; Sonar analysis when a token is available; publishes test reports and binary-compatibility reports; on push publishes snapshots (`publishToSonatype docs`) and the guide to GitHub Pages; then calls `graalvm-latest.yml` |
| `graalvm-latest.yml` | called by Java CI | Builds a matrix of native test tasks and runs them on GraalVM 25 |
| `graalvm-dev.yml` | (not inspected in detail) | Native tests against GraalVM dev builds |
| `python.yml` | push / PR | Runs `pythonCheck -Ppython-ci` when a project applies `io.micronaut.build.internal.python` |
| `release.yml` | GitHub release published | Vulnerability audit (`.github/scripts/vulnerability-audit.sh`), pre-release, publish to Sonatype/Maven Central, docs |
| `publish-snapshot.yml`, `central-sync.yml`, `sonatype.yml`, `sonar-pr.yml` | various | Snapshot publishing, Central sync, Sonar for PRs (details not inspected) |

Most workflow files carry a header saying they are synced from `micronaut-projects/micronaut-project-template` and should be edited there.

## Release process

Per `README.md`: set `projectVersion` in `gradle.properties` to the release version, create a GitHub release with a `v`-prefixed tag, and the Release workflow publishes. The release commit at this checkout is `[skip ci] Release v7.2.1`.

## Compatibility checks

The Micronaut build plugin runs binary-compatibility checks against the previous release; accepted breaking changes are listed in `config/accepted-api-changes.json`. New modules (`mybatis`, `jdbc-sqlite`) enable the check only after `7.1.0`. Checkstyle rules live in `config/checkstyle/`.
