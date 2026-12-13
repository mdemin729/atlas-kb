---
title: Development, build and CI
summary: How to build and test the Gradle multi-project (Testcontainers Redis, docs-examples in four languages, GraalVM native suite), the convention plugins in buildSrc, and the GitHub Actions pipelines.
order: 90
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/
  - test-suite-utils/build.gradle.kts
  - test-suite-utils/src/main/java/io/micronaut/redis/testcontainers/Redis.java
  - test-suite-graal/build.gradle
  - docs-examples/
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - .github/workflows/graalvm-latest.yml
---

# Development, build and CI

## Tooling

| Item | Value | Evidence |
|---|---|---|
| Build | Gradle wrapper, Micronaut build plugins `io.micronaut.build.shared.settings` 8.1.3 | `settings.gradle`, `gradle/wrapper/gradle-wrapper.properties` |
| Group / version | `io.micronaut.redis` / `7.2.0` | `gradle.properties` |
| Java | CI uses GraalVM JDK 25 | `.github/workflows/gradle.yml` |
| Lettuce | `io.lettuce:lettuce-core` 7.6.0.RELEASE (managed, `managed-lettuce`) | `gradle/libs.versions.toml` |
| Micronaut platform | core 5.2.9, cache 6.1.1, micrometer 6.0.2, serde 3.1.1, session 5.1.0, test 5.1.1 | `gradle/libs.versions.toml` |
| Tests | JUnit Platform, Testcontainers, `com.redis.testcontainers:testcontainers-redis` 1.6.4 | `gradle/libs.versions.toml` |
| Docker | Required for tests (Testcontainers starts Redis) | `test-suite-utils/.../Redis.java` |

The Micronaut version catalogs for core, cache, micrometer, serde and session are imported in `settings.gradle` (`importMicronautCatalog(...)`), giving the `mn`, `mnCache`, `mnMicrometer`, `mnSerde`, `mnSession`, `mnTest`, `mnLogging` aliases used in the build files. `useStandardizedProjectNames = true` turns directory `redis-lettuce-core` into project `:micronaut-redis-lettuce-core`.

## Gradle projects

| Project path | Directory | Published | Purpose |
|---|---|---|---|
| `:micronaut-redis-bom` | `redis-bom` | yes (BOM) | Bill of materials (`io.micronaut.build.internal.bom`) |
| `:micronaut-redis-lettuce-core` | `redis-lettuce-core` | yes | See [core](components/core.md) |
| `:micronaut-redis-lettuce-cache` | `redis-lettuce-cache` | yes | See [cache](components/cache.md) |
| `:micronaut-redis-lettuce-session` | `redis-lettuce-session` | yes | See [session](components/session.md) |
| `:micronaut-redis-lettuce-pubsub` | `redis-lettuce-pubsub` | yes | See [pub/sub](components/pubsub.md) |
| `:micronaut-redis-lettuce` | `redis-lettuce` | yes | Aggregate of core + cache + session; has no sources |
| `test-suite-utils` | `test-suite-utils` | not determined (uses `java-base`, not the module plugin) | Shared Testcontainers helper `io.micronaut.redis.testcontainers.Redis` |
| `test-suite-graal` | `test-suite-graal` | no | Micronaut app with `RedisController` used for native-image tests |
| `docs-examples:{codecs,pubsub}-{java,groovy,kotlin,python}` | `docs-examples/` | no | Tested code snippets embedded in the user guide via `snippet::` |

## Convention plugins (`buildSrc`)

| Plugin id | Applies | Used by |
|---|---|---|
| `io.micronaut.build.internal.redis-base` | `mavenCentral()` repository | everything below |
| `io.micronaut.build.internal.redis-module` | `io.micronaut.build.internal.module` + base | the five library modules |
| `io.micronaut.build.internal.redis-native-tests` | `io.micronaut.application`, Netty runtime, GraalVM native | `test-suite-graal` |
| `micronaut-redis.docs-examples-conventions` | `java-library`, tests against `:micronaut-redis-lettuce` + `test-suite-utils` | all docs examples |
| `micronaut-redis.docs-examples-{java,groovy,kotlin,python}-conventions` | language-specific compiler/annotation processing | the per-language examples |

The library modules additionally configure `micronautBuild.binaryCompatibility.enabledAfter("7.0.0")` (core, cache, session); the pub/sub module disables `findBaseline` because it has no earlier release to compare against (`redis-lettuce-pubsub/build.gradle`).

## Building and testing

```bash
./gradlew check            # compile, unit/integration tests, checkstyle etc. (CI also runs jacocoReport)
./gradlew :micronaut-redis-lettuce-cache:test
./gradlew pythonCheck -Ppython-ci   # Python docs examples on GraalPy (skipped otherwise)
./gradlew docs             # build the user guide (src/main/docs/guide)
```

Tests start one shared Redis container through `Redis.getContainer()` and pass `redis.uri` into the application context (`test-suite-utils/src/main/java/io/micronaut/redis/testcontainers/Redis.java`). The docs examples show the recommended pattern with `TestPropertyProvider`; Python tests use a Java `@ContextConfigurer` instead because the GraalPy runtime does not exist yet when `TestPropertyProvider` runs (`src/main/docs/guide/testing.adoc`).

`test-suite-graal` substitutes the published `micronaut-redis-lettuce` coordinate with the local project and ships `reflect-config.json`/`proxy-config.json` for its Lettuce dynamic `KeyCommands` interface.

## User guide

The AsciiDoc guide lives in `src/main/docs/guide` with its table of contents in `toc.yml`. Snippets are pulled from `docs-examples/*` with `project-base="docs-examples/codecs"` or `docs-examples/pubsub`, so changing an example changes the guide. Breaking changes are recorded in `src/main/docs/guide/appendix/breaks.adoc`.

## CI pipelines (`.github/workflows`)

Most workflow files are synced from `micronaut-project-template` and carry a "do not edit" header.

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR to `master`, `main`, `X.Y.x` | `./gradlew check jacocoReport`; optional Sonar; uploads binary-compatibility reports; on push publishes snapshots (`publishToSonatype docs`) and the guide to GitHub Pages; then calls `graalvm-latest.yml` |
| `graalvm-latest.yml` | called by Java CI | Builds a matrix of native test tasks and runs them on GraalVM 25 |
| `graalvm-dev.yml` | see file | Native tests on a GraalVM dev build (details not reviewed) |
| `python.yml` (Python CI) | push / PR | Detects projects applying `io.micronaut.build.internal.python` and runs `pythonCheck -Ppython-ci` |
| `release.yml`, `central-sync.yml`, `sonatype.yml`, `publish-snapshot.yml` | release / manual | Publishing to Maven Central / Sonatype (details not reviewed) |
| `sonar-pr.yml` | PR | Sonar analysis for pull requests |

Releasing, per `README.md`: set `projectVersion` in `gradle.properties` to the unreleased version, create a GitHub release whose tag starts with `v` (e.g. `v7.2.0`), and monitor the Release workflow. (The README still mentions JFrog OSS and JCenter, which look out of date compared with the Sonatype steps in `gradle.yml`.)

Secrets referenced by name only: `SONAR_TOKEN`, `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GH_TOKEN`, `GRADLE_ENTERPRISE_ACCESS_KEY`, `DEVELOCITY_PULL_REQUEST_ACCESS_KEY`, `GH_TOKEN_PUBLIC_REPOS_READONLY`, `GH_USERNAME`. CI sets `TESTCONTAINERS_RYUK_DISABLED=true`.

## Contributor notes

`.github/instructions/`, `.clinerules/` and `.agents/skills/` contain coding and documentation guidance aimed at AI assistants and contributors (e.g. how to write docs and Gradle conventions). `MAINTAINING.md` and `SECURITY.md` cover maintenance and vulnerability reporting.
