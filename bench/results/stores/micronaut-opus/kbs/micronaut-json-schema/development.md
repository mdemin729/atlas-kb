---
title: Development, testing and release
summary: How to build and test micronaut-json-schema with Gradle - convention plugins, test suites per language, validator TCK, Oracle test resources, CI workflows and release process.
order: 90
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - buildSrc/src/main/groovy
  - test-suite-validator-tck/build.gradle
  - test-suite-python/build.gradle
  - json-schema-generator/build.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - README.md
---

# Development, testing and release

## Tooling

- **Gradle** wrapper (`gradle/wrapper/gradle-wrapper.properties`) with the Micronaut shared settings plugin `io.micronaut.build.shared.settings` 8.1.5 (`settings.gradle`), which imports the Micronaut, validation, serde, sourcegen, sql and test-resources version catalogs. Library versions are in `gradle/libs.versions.toml` (Micronaut core 5.2.23, sourcegen 2.2.4, NetworkNT 3.0.9, Maven 3.10.0).
- **JDK**: CI builds with GraalVM for Java 25 (`.github/workflows/gradle.yml`). The minimum JDK for consumers is not stated in this repo beyond what the Micronaut build plugins impose.
- Root project `json-schema-parent` applies `io.micronaut.build.internal.parent`; modules apply `io.micronaut.build.internal.json-schema-module` (= `json-schema-base` + `io.micronaut.build.internal.module`), which enables JUnit Platform and full test exception output.

## Common commands

| Goal | Command |
|---|---|
| Build + all JVM tests + coverage | `./gradlew check jacocoReport` (what CI runs) |
| Docs (Asciidoc guide) | `./gradlew docs` |
| Python test suites | `./gradlew pythonCheck -Ppython-ci` |
| One module's tests | `./gradlew :micronaut-json-schema-validator:test` (project names are standardised as `micronaut-json-schema-*`) |

## Test layout

| Project | What it tests |
|---|---|
| Unit tests in each module | e.g. processor tests compile Java/Groovy/Kotlin sources with `micronaut-inject-*-test` |
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin` | Processor + validator end-to-end per language |
| `test-suite-python` | Same via Micronaut's Python support (`io.micronaut.build.internal.python`), with `-Amicronaut.jsonschema.baseUri=https://example.com/schemas` |
| `test-suite-generator-java/-groovy/-kotlin/-python` | Generated beans used from each language; schemas in `test-suite-generator-java/src/test/resources`; `BeanGeneratorTask` (buildSrc) runs `GeneratorMain` |
| `test-suite-validator-tck` | Technology compatibility kit for `JsonSchemaValidator` implementations; tests live in `src/main` and are run by both validator modules' test suites (JUnit Platform Suite); includes `JSON-Schema-Test-Suite` |
| `json-schema-generator` tests | Oracle discovery against Testcontainers Oracle Free via Micronaut Test Resources (`KnownModules.JDBC_ORACLE_FREE`, client timeout 300 s) — requires Docker |

Generator test builds register a shared Gradle build service `MockSchemaServerService` that serves `_fixtures` on `http://127.0.0.1:38080/` so remote `$ref`s resolve offline (`io.micronaut.build.internal.test-suite-generator.gradle`).

## Binary compatibility

Modules declare `binaryCompatibility.enabledAfter(...)` baselines (e.g. `1.7.0` for utils, `2.0.0` for configuration validator, `2.2.0` for build plugins, `2.3.2` for the validator split). CI uploads `binary-compatibility-*.html` reports.

## CI workflows (`.github/workflows/`)

| Workflow | Purpose |
|---|---|
| `gradle.yml` (Java CI) | `check jacocoReport`, Sonar (if token), test report, docs publish to `gh-pages` on push; then calls `graalvm-latest.yml` and `python.yml` |
| `python.yml` | Python test suites, shardable via `python-ci-shards` |
| `graalvm-latest.yml`, `graalvm-dev.yml` | Native-image test runs |
| `publish-snapshot.yml` | Daily snapshot publishing |
| `release.yml`, `central-sync.yml`, `sonatype.yml` | Release and Maven Central sync |
| `sonar-pr.yml`, `update-gradle-wrapper.yml` | Housekeeping |

Most workflow files are synced from `micronaut-project-template` and should not be edited here (header comment in `gradle.yml`).

## Release

Per `README.md`: publish the draft GitHub release with a `v`-prefixed tag, watch the Release workflow, then run "Maven Central Sync". The version is bumped in `gradle.properties` (`projectVersion`).
