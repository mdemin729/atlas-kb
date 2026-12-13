---
title: Development
summary: Building, testing, CI workflows, versions and release/publication of micronaut-starter (Gradle, Java 25, Rocker, GraalVM).
order: 70
sources:
  - gradle.properties
  - settings.gradle
  - .github/workflows/gradle.yml
  - starter-cli/build.gradle
  - starter-web-netty/build.gradle
  - buildSrc/build.gradle
  - README.md
---

# Development

## Tooling

- Gradle wrapper (`gradlew`), Java 25 (`published-module` convention sets source/target 25; CI uses JDK 25 from `adopt`).
- Groovy 5.0.5 and Spock `2.4-groovy-5.0` for tests (`gradle.properties`); test modules are `test-core`, `test-features`, `test-buildtool`, `test-cli`, `test-cloud`, `test-aws`, `test-utils` (shared helpers), `test-suite-graal`.
- Rocker templates compile via the `nu.studer.rocker` plugin into `starter-core/src/generated/rocker`; Spotless excludes `*.rocker.raw` files. Checkstyle config in `config/checkstyle`.
- Versions: `projectVersion=5.2.8`, `micronautVersion=5.2.8`, `micronautCoreVersion=5.2.25`, `rockerVersion=2.4.0`. `buildSrc` has tasks to move to the next snapshot (`GradlePropertiesNextSnapshot`).

## Common commands

| Goal | Command |
|---|---|
| Full verification | `./gradlew check` |
| Build CLI distribution | `./gradlew micronaut-cli:assemble` (zip in `starter-cli/build/distributions`) |
| Run CLI | `./gradlew micronaut-cli:run` |
| Native CLI | `./gradlew micronaut-cli:nativeCompile` (`-Pmusl` for static) |
| Docker image of API | `dockerBuild` / `dockerBuildNative` in `starter-web-netty` |
| Docs | `./gradlew docs` (AsciiDoc in `src/main/docs/guide`) |

## CI

`.github/workflows/gradle.yml` ("Java CI") runs on pushes and PRs to `N.N.x` branches: `./gradlew check` with several `test-*:test` tasks excluded (those run in separate workflows, e.g. `gradle-func.yml`, `graalvm-*.yml`, `python.yml`), then verifies the CLI by unpacking the distribution and running `mn --version`. On push it publishes to Sonatype (`publishToSonatype`) and the docs to GitHub Pages. Other workflows build snapshots: `mn-linux-snapshot.yml`, `mn-macos-snapshot.yml`, `mn-windows-snapshot.yml` (native CLIs), `aws-lambda-snapshot.yml`, `azure-function-snapshot.yml`, `gcf-snapshot.yml`, `gcr-snapshot.yml` (API deployments), and `release.yml` / `release-manually.yml` / `mavenCentral.yml`.

Secrets used (names only): `GRADLE_ENTERPRISE_ACCESS_KEY`, `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GH_TOKEN`; SDKMAN uses `GVM_SDKVENDOR_KEY` and `GVM_SDKVENDOR_TOKEN`.

## Release

Per `README.md`: publish the draft GitHub release with a tag starting with `v` (e.g. `v5.2.8`); the Release workflow publishes to Maven Central. The CLI is also distributed via SDKMAN and Chocolatey (`chocolatey/`).

## Adding a feature

Create a `Feature` bean under `starter-core/src/main/java/io/micronaut/starter/feature/...` implementing `getName`, `supports(ApplicationType)` and `apply(GeneratorContext)`, add Rocker templates if needed, and add tests in `test-features`. Dependencies and coordinates are in the `io.micronaut.internal.starter.coordinates` flow and `gradle/templates.versions.toml`. Exact conventions beyond this were not verified.
