---
title: Development
summary: How to build, test, check style/compat, build docs and release the repository, plus CI workflows.
order: 60
sources:
  - AGENTS.md
  - README.md
  - gradle.properties
  - .github/workflows/gradle.yml
  - settings.gradle.kts
---

# Development

## Build and test

- Always use the wrapper: `./gradlew`. Project paths use Micronaut naming: directory `serde-jackson` is project `:micronaut-serde-jackson`.
- Compile first: `./gradlew -q :micronaut-<module>:compileTestJava :micronaut-<module>:compileTestGroovy`.
- Targeted test: `./gradlew :micronaut-<module>:test --tests 'pkg.ClassTest'`; then the whole module's `test` (do not use `-q` for tests).
- Style: `./gradlew -q cM` (aggregate Checkstyle); `./gradlew -q spotlessCheck` / `spotlessApply`.
- Binary compatibility: `./gradlew -q japiCmp` when public signatures change.
- Docs: `./gradlew -q docs` or `publishGuide`; guide sources are AsciiDoc in `src/main/docs/guide` with `toc.yml`.
- Dependencies come from `gradle/libs.versions.toml`; shared build logic in `buildSrc` (`io.micronaut.build.internal.serde-module`, `serde-tck-suite`, `serde-tests`, `serde-examples`, `serde-native-examples`, `serde-python-examples`, `convention-nullaway`).
- Java 25 is used in CI. Tests include Spock/Groovy, Kotlin (kapt) and JUnit; see `gradle.properties` for Kotlin daemon `--add-opens`.

## Coding rules

No reflection; `@Internal` on non-user APIs; `jakarta.inject`; JSpecify `@NullMarked` via `package-info.java`; hot-path serdes precompute state. Details in `AGENTS.md`.

## CI (`.github/workflows`)

| Workflow | Purpose |
|---|---|
| `gradle.yml` ("Java CI") | `./gradlew check jacocoReport`, Sonar, snapshot publish (`publishToSonatype docs`) and GitHub Pages docs on push; then calls `graalvm-latest.yml` |
| `graalvm-latest.yml`, `graalvm-dev.yml` | Native-image tests |
| `json-tck.yml` | Jakarta JSON-P/JSON-B TCK runs and results publication |
| `release.yml`, `central-sync.yml`, `sonatype.yml` | Release to Maven Central; tags start with `v` |
| `python.yml`, `sonar-pr.yml`, `update-gradle-wrapper.yml` | Python examples, PR Sonar, wrapper updates |

Release steps (README): publish the draft GitHub release (tag `vX.Y.Z`), monitor the Release workflow, then run Maven Central Sync.

`benchmarks/` holds JMH benchmarks (see `benchmarks/AGENTS.md`).
