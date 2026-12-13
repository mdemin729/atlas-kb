---
title: Development
summary: How to build and test micronaut-cache - Gradle convention plugins, version catalog, the cache-tck spec suite, per-language and native/Python test suites, Testcontainers needs, CI workflows and release publishing.
order: 100
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.cache-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.cache-test-suite.gradle
  - cache-tck/build.gradle.kts
  - test-suite-caffeine-native/build.gradle
  - test-suite-caffeine-python/build.gradle.kts
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
---

# Development

## Tooling

| Tool | Where defined | Notes |
|---|---|---|
| Gradle wrapper | `gradle/wrapper/gradle-wrapper.properties` | Use `./gradlew`; build cache and parallel builds enabled in `gradle.properties` |
| Micronaut build plugins | `settings.gradle` (`io.micronaut.build.shared.settings` 8.1.4) and `buildSrc/` | Standardized project names, version-catalog imports, BOM, publishing, docs, binary compatibility |
| JDK | CI uses Java 25 (GraalVM CE in `.github/workflows/gradle.yml`) | Javadoc links point at Java 17 APIs (`jdkapi` in `gradle.properties`); the minimum supported JDK is not stated in the repository |
| Docker | Required for Testcontainers-based tests | Hazelcast, Infinispan, Ehcache (cluster) and Oracle XE (`testcontainers-oracle-xe`) tests |

`settings.gradle` imports the Micronaut catalogs (`mn`, `mnData`, `mnFlyway`, `mnMicrometer`, `mnSerde`, `mnSql`, `mnTestResources`, `mnValidation`) and `useStandardizedProjectNames = true`, which is why project accessors look like `projects.micronautCacheCore` and published artifacts are named `micronaut-cache-<module>`. Third-party versions are in `gradle/libs.versions.toml` (Micronaut core `5.2.22`, Caffeine `3.3.0`, Ehcache `3.12.0`, Hazelcast `5.7.0`, Infinispan `16.3.0`).

## Convention plugins (`buildSrc`)

| Plugin id | Applied by | Effect |
|---|---|---|
| `io.micronaut.build.internal.cache-module` | All library modules | Applies `io.micronaut.build.internal.module` + `cache-base`; configures `ossIndexAudit` (excludes compile-only deps and `CVE-2025-24970`) |
| `io.micronaut.build.internal.cache-base` | via `cache-module` | Shared base configuration |
| `io.micronaut.build.internal.cache-test-suite` | `test-suite-*` modules | Java base plugin, Maven Central, JUnit Platform |
| `io.micronaut.build.internal.cache-test-suite-kotlin` | Kotlin test suites | Kotlin variant of the above |

The root `build.gradle` applies `io.micronaut.build.internal.parent` and the binary-compatibility check, enabled for releases after `6.2.0`, and passes library versions into the guide (`publishGuide`).

## Common commands

| Goal | Command |
|---|---|
| Full build with tests and coverage (as CI) | `./gradlew check jacocoReport --continue` |
| Test one module | `./gradlew :micronaut-cache-caffeine:test` (project paths follow standardized names; confirm with `./gradlew projects`) |
| Python guide examples | `./gradlew pythonCheck -Ppython-ci` |
| Docs | `./gradlew docs` (output in `build/docs`) |

## Test layout

- **Module tests** live in each module's `src/test` (mostly Spock/Groovy). Hazelcast and Infinispan tests receive the managed product version through the system properties `hazelcastVersion` / `infinispanVersion` so containers match the client.
- **`cache-tck`** is a published-style module whose *main* source set contains Spock specs: `AbstractSyncCacheSpec`, `AbstractAsyncCacheSpec`, and helper beans `CounterService`, `AsyncCounterService`, `PublisherService` (`cache-tck/src/main/groovy/io/micronaut/cache/tck/`). Providers (`cache-ehcache`, `cache-hazelcast`, `cache-infinispan`, `cache-oracle`) extend these specs from their test source sets to prove they honour the SPI contract. Spock and Objenesis are `implementation`/`runtimeOnly` there on purpose (see comment in `cache-tck/build.gradle.kts`).
- **`test-suite-caffeine-{java,groovy,kotlin}` / `test-suite-hazelcast-{java,groovy,kotlin}`** hold the code samples included in the user guide, compiled and tested in each language.
- **`test-suite-*-python`** compile the guide examples with Micronaut's Python compiler (`micronaut-inject-python`); they only run with `-Ppython-ci` (`test-suite-caffeine-python/build.gradle.kts`).
- **`test-suite-caffeine-native`** runs tests as a GraalVM native image (`org.graalvm.buildtools.native`, metadata repository enabled) to validate `CaffeineFeature`.
- Oracle tests use `cache-oracle/src/test/resources/db/test-migration/oracle-cache/V2__test_oracle_cache_schema.sql` (picked up by the extra Flyway location) and `oracle-init/grant-cleanup-job-privileges.sql`.

## CI pipeline

```mermaid
flowchart LR
    push["push or PR to main, master, N.N.x"]
    build["Java CI build job<br/>check jacocoReport, Java 25"]
    sonar["Sonar analysis<br/>(if token available)"]
    snap["publishToSonatype docs<br/>(push only)"]
    pages["GitHub Pages gh-pages<br/>(push only)"]
    native["graalvm-latest.yml<br/>native tests"]
    python["python.yml<br/>pythonCheck -Ppython-ci"]

    push --> build --> sonar
    build --> snap --> pages
    sonar -->|"quality gate not failed"| native
    sonar -->|"quality gate not failed"| python
```

| Workflow | Trigger | Purpose |
|---|---|---|
| `.github/workflows/gradle.yml` (Java CI) | push / PR on `main`, `master`, `[0-9]+.[0-9]+.x` | Build, test, Sonar, snapshot publishing, guide to GitHub Pages |
| `graalvm-latest.yml`, `graalvm-dev.yml` | Called from Java CI / scheduled (dev not inspected in detail) | Native-image tests |
| `python.yml` | Called from Java CI | Python test suites on GraalVM |
| `release.yml` | GitHub release published | Vulnerability audit, pre-release, publish to Sonatype OSSRH, docs |
| `central-sync.yml`, `sonatype.yml`, `publish-snapshot.yml`, `sonar-pr.yml` | Various | Maven Central sync and auxiliary publishing/analysis |

Most workflow files carry a header saying they are synced from `micronaut-project-template` and should not be edited locally. Secrets referenced by the workflows (Sonatype, Develocity, Sonar, GitHub tokens) are repository secrets; their values are not in the repository.

## Release process

From `README.md` and `release.yml`: publish the draft GitHub release with a `v`-prefixed tag (for example `v6.2.0`); the Release workflow audits dependencies, sets the version, publishes artifacts to Sonatype/Maven Central and publishes the guide. The commit at this snapshot is `[skip ci] Release v6.2.0`.

## Documentation

The user guide is AsciiDoc under `src/main/docs/guide/` with `toc.yml` as the table of contents. It includes sections for Redis and MicroStream, but those integrations live in other repositories (the Redis section links to Micronaut Redis); there are no corresponding modules here. The repository also contains AI-assistant instruction files (`.agents/`, `.clinerules/`, `.github/instructions/`) used for contributor tooling; they do not affect the build.
