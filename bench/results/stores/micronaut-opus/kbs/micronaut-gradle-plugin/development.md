---
title: Development, testing and release
summary: How to build and test the plugins (module tests, TestKit functional tests, Docker/GraalVM guards), the buildSrc conventions, docs generation, and the CI, snapshot, release and Maven Central workflows.
order: 90
sources:
  - settings.gradle
  - gradle.properties
  - build.gradle
  - buildSrc/build.gradle
  - buildSrc/src/main/groovy/io.micronaut.internal.build.gradle-plugin.gradle
  - buildSrc/src/main/groovy/io.micronaut.internal.build.testing.gradle
  - buildSrc/src/main/groovy/io.micronaut.internal.build.functional-testing.gradle
  - buildSrc/src/main/groovy/io.micronaut.internal.build.processed-sources.gradle
  - functional-tests/build.gradle
  - minimal-plugin/src/testFixtures/groovy/io/micronaut/gradle/AbstractGradleBuildSpec.groovy
  - .github/workflows/gradle.yml
  - .github/workflows/release.yml
  - .github/workflows/central-sync.yml
  - .github/workflows/publish-snapshot.yml
  - .github/workflows/graalvm-latest.yml
  - AGENTS.md
  - MAINTAINING.md
---

# Development, testing and release

## Tooling

- Gradle wrapper (version kept in sync from `micronaut-project-template`, see `MAINTAINING.md`). Settings use `io.micronaut.build.shared.settings` 8.0.0 (`settings.gradle`).
- CI builds with Java 25 (GraalVM CE in `gradle.yml`, Temurin in release workflows). Plugin source is Java (records, switch expressions, pattern matching); tests are Groovy/Spock.
- `gradle.properties`: `projectVersion=5.1.0`, `projectGroup=io.micronaut.gradle`, parallel + build cache on, configuration cache **off** for this repository's own build.
- Dependency versions live in `gradle/libs.versions.toml` (Kotlin, KSP, Shadow, native-build-tools, bmuschko Docker plugin, Micronaut AOT/OpenAPI/Test Resources/JSON Schema, base-image versions).

## buildSrc conventions

| Convention plugin | Role |
|---|---|
| `io.micronaut.internal.build.gradle-plugin` | Applied by every plugin module: `java-gradle-plugin`, `com.gradle.plugin-publish`, `maven-publish`, Groovy, quality checks; creates the `micronautPlugins { register(alias, class, description) }` DSL; reproducible jars; Log4j ≥ 2.15 constraint; Checkstyle disabled. Publishes "local" copies with version `-SNAPSHOT` → `-DUMMY` into `build/repo` (task `publishPluginToProjectRepo`, exposed via the `repository` configuration) for TestKit |
| `io.micronaut.internal.build.testing` | Spock 2 + JUnit Platform, JaCoCo for TestKit, passes `GRAALVM_HOME` (or `JAVA_HOME`) and `micronautVersion` (= `micronaut-platform` in the catalog) to tests, `maxParallelForks = cores/2`, Develocity predictive test selection |
| `io.micronaut.internal.build.functional-testing` | For `functional-tests`: aggregates every plugin's local repo into `build/aggregatedRepo` (`prepareRepository`) and passes `-Dinternal.plugin.repo` and `-Dproject.version` plus Kotlin/KSP/Shadow versions |
| `io.micronaut.internal.build.processed-sources` | Replaces `%<ALIAS>_VERSION%` tokens in `src/templates/java` with catalog versions (used by `aot-plugin` for `Versions.AOT_VERSION`) |
| `io.micronaut.internal.build.documented` | AsciiDoc guide build (`build.gradle` sets attributes such as `native-build-tools-version`, `micronaut-version`, `shadow-version`) |

`minimal-plugin/build.gradle` additionally generates `io.micronaut.gradle.DefaultVersions` via `writeDefaultVersions` (`WriteVersions` in buildSrc).

## Tests

```mermaid
flowchart LR
  mod["module src/test/groovy<br/>(Spock + TestKit)"]
  fix["minimal-plugin testFixtures<br/>AbstractGradleBuildSpec"]
  ft["functional-tests<br/>cross-plugin TestKit"]
  repo["build/repo per module<br/>-DUMMY versions"]
  agg["functional-tests/build/aggregatedRepo"]
  samples["samples/*"]
  mod --> fix
  ft --> fix
  repo --> agg --> ft
  samples --> fix
```

- Every module has Spock specs extending `AbstractGradleBuildSpec` (from `testFixtures(projects.micronautMinimalPlugin)`), which writes build scripts into a temp dir and runs Gradle TestKit. It also copies sample projects from `samples/` into the test build.
- `AbstractGradleBuildSpec` exposes guards such as `isDockerAvailable()` and GraalVM detection via `GRAALVM_HOME/bin/native-image`. `AGENTS.md` asks contributors to use these guards rather than assuming Docker or GraalVM.
- `functional-tests` covers plugin combinations (`pluginUnderTest('platform-catalog')`, `'minimal'`, `'graalvm'`, `'docker'`, `'aot'`, `'gradle'`, `'openapi'`, `'test-resources'`, `'openrewrite'`, `'configuration-validation'` in `functional-tests/build.gradle`). It resolves plugins from the aggregated local repository, not from the included projects.
- `openapi-plugin` tests are forced to `maxParallelForks = 1`.

Common commands (from `AGENTS.md`):

| Goal | Command |
|---|---|
| Single module | `./gradlew :micronaut-docker-plugin:test` (module names are `micronaut-<dir>`) |
| Targeted functional test | `./gradlew :functional-tests:test --tests '...'` |
| Everything CI runs | `./gradlew check --no-daemon --continue` |
| User guide | `./gradlew docs` (output in `build/docs`, source `src/docs/asciidoc/index.adoc`) |

## CI and release workflows

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR to `master` and `N.N.x` | `./gradlew check`, Sonar on push if `SONAR_TOKEN`, JUnit report, binary-compatibility reports. Snapshot publishing and GitHub Pages steps are conditioned on `matrix.java == '17'` while the matrix only contains `'25'`, so they do not run from this workflow as written |
| `graalvm-latest.yml` | push / PR to `master` and `N.N.x` | Build a matrix of native test tasks with `micronaut-projects/github-actions/graalvm/*` (Java 25) |
| `graalvm-dev.yml` | cron, Mon–Fri 01:00 UTC | Same matrix approach on a schedule ("GraalVM Dev CI"; the exact GraalVM distribution was not checked) |
| `publish-snapshot.yml` | manual | `./gradlew publishToSonatype` |
| `release.yml` | GitHub release published | Vulnerability audit (`.github/scripts/vulnerability-audit.sh`, advisory for `-M`/`-RC`), pre-release version bump, `publishPlugins docs` to the Gradle Plugin Portal, GitHub Pages docs, post-release |
| `central-sync.yml` | manual with `release_version` | `publishToSonatype closeAndReleaseSonatypeStagingRepository` from tag `v<version>` |
| `update-gradle-wrapper.yml` | cron, Saturdays 03:00 UTC | Only runs in `micronaut-project-template` (guarded by `if:`); a no-op here |

Several workflows are synchronized from `micronaut-project-template` and should not be edited locally (`MAINTAINING.md`, `AGENTS.md`). Secrets used are referenced by name only in the workflow files (e.g. `GRADLE_PUBLISH_KEY`, `GRADLE_PUBLISH_SECRET`, `SONATYPE_USERNAME`, `GRADLE_ENTERPRISE_ACCESS_KEY`).

## Contributor rules worth knowing (from `AGENTS.md`)

- Keep plugin logic lazy and configuration-cache friendly; no network, Docker or native-image work at configuration time.
- High-level plugins must compose, not duplicate, logic from `minimal-plugin`, `docker-plugin`, `graalvm-plugin`.
- Do not hard-code generated output paths in tests when a task property exposes them.
- Keep guide prose, samples, TestKit coverage and public API aligned.
