---
title: Development, build and release
summary: How to build and test the Gradle multi-project, what the buildSrc convention plugins and test suites do, and how CI, native tests, docs publishing and Maven Central releases work.
order: 90
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - .sdkmanrc
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-base.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-registry.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-test-suite.gradle
  - micrometer-bom/build.gradle
  - test-suite-python/build.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/release.yml
  - .github/workflows/graalvm-latest.yml
  - README.md
---

# Development, build and release

## Tooling

| Tool | Version / source |
|---|---|
| JDK | GraalVM Java 25 (`.sdkmanrc`: `java=25.0.1-graal`; CI matrix `java: ['25']`) |
| Gradle | Wrapper in `gradle/wrapper`; parallel and build cache enabled in `gradle.properties` |
| Micronaut build plugins | `io.micronaut.build.shared.settings` 8.1.4 (`settings.gradle`), `io.micronaut.build.internal.*` plugins applied by the convention plugins |
| Version catalog | `gradle/libs.versions.toml` plus imported Micronaut catalogs (`mn`, `mnAws`, `mnCache`, `mnGrpc`, `mnR2dbc`, `mnRxjava3`, `mnSerde`, `mnSql`, `mnData`, `mnValidation`, `mnReactor`) |

Key managed versions: Micronaut `5.2.15` (platform `5.2.2`), Micrometer `1.17.1`, Micrometer Tracing `1.7.1`, New Relic telemetry registry `0.10.0`, Prometheus pushgateway exporter `1.9.0`, datasource-micrometer `2.3.0`.

## Common commands

| Goal | Command |
|---|---|
| Compile and test everything | `./gradlew check` |
| CI build incl. coverage | `./gradlew check jacocoReport --no-daemon --continue` |
| Test one module | `./gradlew :micronaut-micrometer-core:test` (standardized project names; directory `micrometer-core`) |
| Build the user guide | `./gradlew docs` (output `build/docs`) |
| Python doc examples | `./gradlew pythonCheck` (CI adds `-Ppython-ci` and sharding) |
| Publish snapshot | `./gradlew publishToSonatype` |

The project-path form for a single module is inferred from `useStandardizedProjectNames = true` and the `projects.micronautMicrometerCore` accessors used in build files.

## Convention plugins (buildSrc)

| Plugin | Applies to | Does |
|---|---|---|
| `io.micronaut.build.internal.micrometer-base` | everything | Adds Maven Central repository on top of `io.micronaut.build.internal.base` |
| `io.micronaut.build.internal.micrometer-module` | all published modules | `io.micronaut.build.internal.module` (publishing, checkstyle, binary-compatibility) + `api io.micrometer:micrometer-core` |
| `io.micronaut.build.internal.micrometer-registry` | `micrometer-registry-*` | Module plugin + `api` on `micronaut-micrometer-core`, `compileOnly micronaut-management`, standard test deps |
| `io.micronaut.build.internal.micrometer-test-suite` | `test-suite*` | Test-only deps on core, HTTP client/server, management, serde; group `io.micronaut.micrometer.example`; JUnit Platform |

`micrometer-bom` uses `io.micronaut.build.internal.bom`. Its suppressions document past decisions: `io.micrometer:concurrency-tests` is excluded from the BOM check because it is not published, the Jackson 2 BOM was removed when moving to a Jackson 3 baseline, and `micronaut-micrometer-registry-wavefront` was removed as end-of-life.

## Tests

- Each module has its own tests under `src/test` (Spock/Groovy and JUnit 5; core uses `micronaut-test-junit5` plus Groovy).
- `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-python` hold the examples that the AsciiDoc guide includes through `snippet::` macros, so every documented example is compiled and run in four languages. In the Python suite annotation processors are `testImplementation` because the Python compiler uses the compile classpath as processor path (`test-suite-python/build.gradle`).
- `test-suite/micronaut-serialization` and `test-suite/test-observation-datasource` are integration suites (Serde with the endpoints; JDBC observation with H2 / Micronaut Data).
- Binary compatibility against the previous release is checked by the Micronaut build plugin; intentional breaks are listed in `config/accepted-api-changes.json`.

## CI pipeline

```mermaid
flowchart LR
    push["push / PR to main or N.N.x"]
    build["Java CI: check + jacocoReport"]
    sonar["Sonar quality gate"]
    native["GraalVM Latest CI<br/>native test matrix"]
    py["Python CI<br/>sharded pythonCheck"]
    snap["publishToSonatype + docs<br/>(branch pushes only)"]
    pages["GitHub Pages gh-pages"]

    push --> build --> sonar
    sonar -->|"not failed"| native
    sonar -->|"not failed"| py
    build -->|"push events"| snap --> pages
```

Workflows in `.github/workflows` are synced from the micronaut-project-template repository ("Do not edit this file directly"). Other workflows: `release.yml` (on GitHub release: vulnerability audit, `publishToMavenCentral --publishing-type=AUTOMATIC`, docs, SLSA provenance), `central-sync.yml` (manual Maven Central sync), `publish-snapshot.yml`, `graalvm-dev.yml`, `sonar-pr.yml`, `sonatype.yml` (vulnerability audit using `.github/scripts/vulnerability-audit.sh`).

CI secrets are referenced by name only (Sonatype, GPG, Develocity, GitHub tokens); none are stored in the repository.

## Releasing

Per `README.md`: set `projectVersion` in `gradle.properties` to the release version, create a GitHub release with a `v`-prefixed tag, and the `Release` workflow publishes artifacts and docs. The current checkout is `projectVersion=6.1.2`. Milestone/RC tags run the vulnerability audit in advisory mode.

## Repository AI-assistant files

`.agents/skills/`, `.clinerules/` and `.github/instructions/` contain guidance files for coding assistants (coding conventions, docs, Gradle). They do not affect the build.
