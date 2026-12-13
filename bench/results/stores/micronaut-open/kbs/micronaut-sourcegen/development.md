---
title: Development
summary: Building, testing, CI and release of micronaut-sourcegen: Gradle modules, JDK 25 requirement, test suites per backend, and the publish workflow.
order: 50
sources:
  - settings.gradle.kts
  - gradle.properties
  - gradle/libs.versions.toml
  - .github/workflows/gradle.yml
  - test-suite-java/build.gradle.kts
  - README.md
---

# Development

## Tooling

- Gradle wrapper (`./gradlew`), Micronaut build plugin `io.micronaut.build.shared.settings` 8.1.2 and convention plugins in `buildSrc/` (`sourcegen-module`, `sourcegen-testsuite`, `sourcegen-nullaway`, ...). NullAway/ErrorProne run via `sourcegen-nullaway`; checkstyle config in `config/checkstyle`, spotless license header in `config/spotless.license.java`.
- CI builds with GraalVM JDK 25 (`.github/workflows/gradle.yml`); `sourcegen-bytecode-writer-jdk` has a Java 25 toolchain.
- Version catalogs: `gradle/libs.versions.toml` (ASM 9.10.1, KotlinPoet 2.3.0, Micronaut 5.2.5; Micronaut Data and Validation catalogs are imported in `settings.gradle.kts`). `projectVersion=2.2.4`, group `io.micronaut.sourcegen` (`gradle.properties`).

## Commands

| Command | Purpose |
|---|---|
| `./gradlew check` | Compile, tests, checkstyle (CI runs `check jacocoReport --no-daemon --continue`) |
| `./gradlew :sourcegen-generator-java:test` | One module's tests |
| `./gradlew -q spotlessCheck` | License header/format check (recommended when adding files per `SKILL.md`) |
| `./gradlew docs` | Build the Asciidoc guide from `src/main/docs/guide` |

## Test suites

| Project | Backend exercised |
|---|---|
| `test-suite-java` | Java source (`-Dsourcegen.backend=java`), including Micronaut Data and validation processors |
| `test-suite-bytecode`, `test-suite-bytecode-jdk` | Bytecode backends |
| `test-suite-kotlin`, `test-suite-custom-generators-kotlin` | Kotlin via KSP |
| `test-suite-custom-annotations`, `test-suite-custom-generators` | Shared annotations and example visitors |
| `test-suite-groovy` | Disabled (commented out in `settings.gradle.kts`) |

Shared TCK sources live in `test-suite-tck` (referenced by `test-suite-java` via `srcDir`; I did not inspect that directory).

## CI and release

- `gradle.yml`: build/test on push to `master`/`main`/`N.N.x` and PRs; optional Sonar; on pushes publishes snapshots (`publishToSonatype`) and docs to GitHub Pages; then `graalvm-latest.yml` native tests.
- Release: publish the draft GitHub release with a `v`-prefixed tag; the `Release` workflow runs, then the "Maven Central Sync" workflow (`README.md`). Several workflows are synced from `micronaut-project-template`; do not edit them locally.
