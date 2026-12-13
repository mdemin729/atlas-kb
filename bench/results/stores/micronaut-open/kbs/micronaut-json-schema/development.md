---
title: Development, build and CI
summary: How to build and test the Gradle multi-project, the test-suite modules, generator fixture tasks, CI workflows and the release process.
order: 60
sources:
  - settings.gradle
  - README.md
  - buildSrc/src/main/groovy/io.micronaut.build.internal.test-suite-generator.gradle
  - test-suite-generator-java/build.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
---

# Development, build and CI

## Build

- Gradle with the `io.micronaut.build.shared.settings` plugin (`settings.gradle`); version catalogs imported from Micronaut core, validation, serde, sourcegen, sql and testresources. Type-safe accessors (`projects.micronautJsonSchema...`) are enabled and `useStandardizedProjectNames = true` maps `json-schema-x` dirs to `micronaut-json-schema-x` artifacts.
- CI runs on Java 25 on GraalVM (`.github/workflows/gradle.yml`); `.sdkmanrc` pins a local JDK.
- Main commands: `./gradlew check` (tests, checkstyle, binary compatibility), `./gradlew docs`.

## Test modules

| Module | Purpose |
|---|---|
| `test-suite` | Processor tests; also supplies `expected-llama.schema.json` used in docs |
| `test-suite-groovy`, `test-suite-kotlin` | Processor behaviour from Groovy and Kotlin |
| `test-suite-python` | Python tests under `src/test/python/...` (GraalPy; run by the `python.yml` workflow when the `python-ci` property is set) |
| `test-suite-generator-java/-groovy/-kotlin/-python` | Generate beans from schema fixtures in `test-suite-generator-java/src/test/resources` at build time (`BeanGeneratorTask` tasks such as `generateAnimals`, `generateFood`, `generateGithub`, `generateWordPress`, `generateRef`) and test them |
| `test-suite-validator-tck` | Shared technology compatibility kit run by both validator modules |

`generateRef` resolves `$ref`s against a mock HTTP server (`MockSchemaServerService`, fixed `127.0.0.1:38080`, fixtures in `_fixtures`) so builds need no network. The generator module's tests use a Testcontainers Oracle Free image via Micronaut Test Resources (`TESTCONTAINERS_RYUK_DISABLED=true` in CI), so Docker is required for them.

## CI workflows (`.github/workflows`)

`gradle.yml` (build, Sonar, docs to GitHub Pages on push, then reusable `graalvm-latest.yml` native tests and `python.yml`), `graalvm-dev.yml`, `publish-snapshot.yml` (daily), `release.yml`, `central-sync.yml`, `sonatype.yml`, `sonar-pr.yml`, `update-gradle-wrapper.yml`. Most are synced from `micronaut-project-template`; per their headers they should not be edited here.

## Release

Per `README.md`: publish the draft GitHub release with a tag starting with `v` (for example `v2.4.0`), watch the Release workflow, then run the Maven Central sync. Snapshots go to Sonatype snapshots.

## Docs

Asciidoc in `src/main/docs/guide`, ordered by `toc.yml`; code snippets are pulled from the test suites.
