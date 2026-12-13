---
title: Development, build and CI
summary: How to build and test Micronaut Data - Gradle convention plugins, JDK 25/GraalVM, Testcontainers-based test resources, TCK modules, doc examples, benchmarks, and the GitHub Actions CI/release pipeline.
order: 100
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - .sdkmanrc
  - buildSrc/src/main/groovy/io.micronaut.build.internal.data-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.data-tck-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.data-python-example.gradle
  - data-bom/build.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
  - .github/workflows/oracle-test-pilot.yml
  - README.md
---

# Development, build and CI

## Tooling

| Tool | Version / source |
|---|---|
| JDK | GraalVM `25.0.1-graal` (`.sdkmanrc`). CI uses Java 25 with GraalVM (`.github/workflows/gradle.yml`) |
| Gradle | Wrapper in the repository. Settings plugin `io.micronaut.build.shared.settings` `8.1.3` (`settings.gradle:9`) |
| Micronaut | Core `5.2.12`, platform `5.1.5` (`gradle/libs.versions.toml`) |
| Kotlin | `2.4.20`, KSP `2.3.12` |
| Groovy | `5.1.2`. Spock is used for most tests |
| ANTLR | `4.13.2`, generates the Jakarta Query parser in `data-processor` |
| Jakarta Data | `1.1.0-M4` |
| Docker | Required by tests that use Testcontainers / Micronaut Test Resources |

The project version is `projectVersion=5.2.5` in `gradle.properties`. Gradle caching is on, parallel builds and the daemon are off, and Metaspace is raised to 2000m.

## Build structure

- `settings.gradle` includes all modules and imports the version catalogs of the sibling Micronaut projects (`micronaut-sql`, `micronaut-r2dbc`, `micronaut-mongo`, `micronaut-serde`, `micronaut-spring`, …) under aliases such as `mnSql` and `mnR2dbc`. `useStandardizedProjectNames = true` gives every project the `micronaut-` prefix, for example `:micronaut-data-jdbc` and `micronaut-doc-examples:micronaut-jdbc-example-java` (see `.github/workflows/oracle-test-pilot.yml`).
- Convention plugins in `buildSrc/src/main/groovy/`:

| Plugin id | Applied to |
|---|---|
| `io.micronaut.build.internal.data-module` | Published library modules (applies `io.micronaut.build.internal.module` and `java-library`) |
| `io.micronaut.build.internal.data-kotlin` | Modules with Kotlin sources (`data-model`, `data-runtime`, `data-tx`, `data-connection`) |
| `io.micronaut.build.internal.data-tck` / `data-tck-module` | Test kits. `data-tck-module` publishes them with binary-compatibility checks and Checkstyle disabled |
| `io.micronaut.build.internal.data-example`, `data-kotlin-example`, `data-kotlin-ksp-example`, `data-native-example`, `data-python-example` | `doc-examples/*` |
| `io.micronaut.build.internal.data-benchmark`, `data-micronaut-benchmark`, `data-spring-benchmark` | `benchmarks/*` |

- `data-bom` publishes a BOM that excludes projects whose names contain `benchmark` or `example`, or end in `-tck` (`data-bom/build.gradle`).

## Common commands

```bash
./gradlew check                       # compile + all tests (what CI runs, plus jacocoReport)
./gradlew :micronaut-data-jdbc:test   # one module (standardized project name)
./gradlew docs                        # build the Asciidoc user guide into build/docs
./gradlew pythonCheck -Ppython-ci     # Python doc-example tests (skipped unless -Ppython-ci)
```

The exact task names for single modules follow the standardized project names. Check `./gradlew projects` if a name does not resolve.

## Testing strategy

- **Test resources**: `data-jdbc`, `data-r2dbc`, `data-hibernate-jpa`, `data-hibernate-reactive` and `data-mongodb` apply `io.micronaut.test-resources`. It starts MySQL, MariaDB, Postgres, SQL Server and Oracle XE/Free containers on demand (`KnownModules.*` in each `build.gradle`). `clientTimeout = 300` seconds. CI sets `TESTCONTAINERS_RYUK_DISABLED=true`.
- **In-memory**: H2 (with H2GIS for geospatial) and SQLite (`test-suite-data-jdbc-sqlite`).
- **TCKs**: `data-tck` (Groovy specs such as `AbstractRepositorySpec`, `AbstractQuerySpec`, `AbstractTransactionSpec`, `AbstractMultitenancySpec`, plus a large set of shared entities in `io.micronaut.data.tck.entities`) and `data-document-tck`. Back-end modules subclass these specs. They are published so that external implementations can reuse them.
- **Jakarta Data TCK**: `jakarta-data-tck/{hibernate,jdbc,mongodb}` with the shared `jakarta-data-tck/support` (project renamed `jakarta-data-support-tck`, so that the `-tck` suffix keeps it out of the BOM; `settings.gradle:187-192`).
- **Processor tests**: `data-processor/src/test` and `test-annotation-processor-java`.
- **Doc examples**: every `doc-examples/*` project is a runnable application with tests. They also act as integration tests, and their code is included in the guide.
- **Native image**: `graalvm-latest.yml` runs after a successful build. `graalvm-dev.yml` runs every other Saturday. `oracle-test-pilot.yml` runs selected native tests against Oracle Database 26ai services.

## CI pipeline (`.github/workflows/`)

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` (Java CI) | Push / PR to `master`, `main`, `x.y.x` | `./gradlew check jacocoReport`, then Sonar (when a token exists), test report, and binary-compatibility report artifacts. On push it also runs `publishToSonatype docs` (snapshots) and deploys docs to `gh-pages`. It then calls the native workflow |
| `graalvm-latest.yml` | Called by `gradle.yml` / PR | Native-image test matrix |
| `graalvm-dev.yml` | Cron `0 1 * * 6` (gated to every other week) | Native tests on GraalVM dev builds |
| `python.yml` | Push / PR | `./gradlew pythonCheck -Ppython-ci` if any project applies `io.micronaut.build.internal.python` |
| `oracle-test-pilot.yml` | see file | Oracle TestPilot database matrix |
| `release.yml` | GitHub release `published` | Pre-release, publish, `./gradlew docs`, deploy docs, post-release (shared `micronaut-projects/github-actions`) |
| `central-sync.yml`, `publish-snapshot.yml` | Manual | Maven Central sync / snapshot publish |
| `sonar-pr.yml`, `sonatype.yml` | PR events | Sonar analysis for forks, Sonatype checks |

Most workflows are synced from `micronaut-projects/micronaut-project-template` and should not be edited in this repository (header comment in each file). `.github/scripts/vulnerability-audit.sh` and `vulnerability-audit-filter.py` support a dependency vulnerability audit.

## Release process

According to `README.md`: set `projectVersion` in `gradle.properties` to the release version, create a GitHub release with a tag that starts with `v` (for example `v5.2.5`), and watch the Release workflow. The latest commit (`[skip ci] Release v5.2.5`) is such a release commit.

## Documentation

The user guide lives in `src/main/docs/guide/` (table of contents in `toc.yml`). It is published to `https://micronaut-projects.github.io/micronaut-data/latest/guide/` (`README.md`). Configuration-property docs are generated by the `micronaut-docs-asciidoc-config-props` annotation processor (`libs.micronaut.docs`), which most modules apply.

## Contributor guidance in the repository

`CONTRIBUTING.md`, `MAINTAINING.md`, `.github/instructions/*.md`, `.clinerules/*.md` and `.agents/skills/*` contain coding, documentation and Gradle conventions for contributors and tooling.
