---
title: Development
summary: How to build, test (unit and TestKit functional tests), version and release micronaut-build itself — Java 25, Gradle wrapper, buildSrc conventions, CI and release workflows, required secrets.
order: 90
sources:
  - AGENTS.md
  - gradle.properties
  - gradle/wrapper/gradle-wrapper.properties
  - settings.gradle.kts
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.gradle-plugin.gradle.kts
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.functional-testing.gradle.kts
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.parent.gradle.kts
  - .github/workflows/gradle.yml
  - .github/workflows/release.yml
  - .github/workflows/update-gradle-wrapper.yml
---

# Development

## Tooling

| Tool | Version / source |
|---|---|
| JDK | 25 (`sourceCompatibility`/`targetCompatibility` in `buildSrc/src/main/kotlin/io.micronaut.build.internal.gradle-plugin.gradle.kts:29`; CI uses Temurin 25) |
| Gradle | wrapper `gradle-9.9.3` (`gradle/wrapper/gradle-wrapper.properties`) |
| Groovy | via `groovy-gradle-plugin` (Gradle's embedded Groovy); downstream default Groovy version is `5.0.4` from the catalog |
| Spock | `2.4-groovy-5.0` in the catalog, but tests here force the `groovy-4` variant to match Gradle's Groovy (`micronaut-gradle-plugins/build.gradle.kts:40`) |

`gradle.properties` enables the build cache and parallel execution and reads Java installations from `JAVA_HOME`.

## Build structure

- Root project `micronaut-build` applies `io.micronaut.build.internal.parent` (buildSrc): group `io.micronaut.build.internal`, version from `projectVersion` (currently `8.2.9`), and nexus publishing to the Sonatype staging API.
- Each plugin project applies `io.micronaut.build.internal.gradle-plugin` (buildSrc): `java-gradle-plugin`, `maven-publish`, `signing`, test-logger, functional testing, javadoc/sources jars, POM metadata, a local `Build` repository at `build/repo`, and the `generateVersions` task.
- Plugin IDs are declared with `micronautBuildPlugin { definePlugin("<name>", "<class>") }` → ID `io.micronaut.build.internal.<name>`; the settings plugin overrides its ID to `io.micronaut.build.shared.settings`.
- `versionsMap.put(key, …)` entries become constants `<KEY>_VERSION` in the generated `DefaultVersions` class (source set `build/generated/versions`). When changing a dependency version, update `gradle/libs.versions.toml` and the matching `versionsMap` entry.
- Develocity scans go to `https://develocity.micronaut.io` only when authenticated (`settings.gradle.kts`).

## Commands

| Goal | Command |
|---|---|
| Unit tests (core) | `./gradlew :micronaut-gradle-plugins:test` |
| Functional tests | `./gradlew :micronaut-gradle-plugins:functionalTest` |
| Kotlin plugin tests | `./gradlew :micronaut-kotlin-build-plugins:test` |
| Everything | `./gradlew check` (depends on `functionalTest`) |
| Publish to local `build/repo` | `./gradlew publishAllPublicationsToBuildRepository` |
| Docs/guidance-only changes | `git diff --check` (per `AGENTS.md`) |

To try a local change in a downstream build, the settings plugin writes `micronaut-build-version` into downstream `buildSrc`/`build-logic` `gradle.properties`; how downstream builds consume a locally built plugin (included build vs. local repository) is not determined from this repository.

## Tests

| Kind | Location | Notes |
|---|---|---|
| Unit (Spock/JUnit Platform) | `micronaut-gradle-plugins/src/test/groovy/` | Docs macros under `io/micronaut/docs/`, catalogs, compat rules, POM parsing, Python sharding |
| Functional (Gradle TestKit) | `micronaut-gradle-plugins/src/functionalTest/groovy/` | Base class `AbstractFunctionalTest` |
| Fixture builds | `micronaut-gradle-plugins/src/functionalTest/gradle-projects/` | `multi-project-bom`, `test-bom-module`, `test-bom-external-inlining`, `test-aot-module`, `test-desugar-lambdas`, `test-micronaut-module`, … |
| Test resources | `micronaut-gradle-plugins/src/test/resources/` | e.g. `io.micronaut.build.utils/releases.json` for the releases dropdown |

`functionalTest` (from `io.micronaut.build.internal.functional-testing`) passes `CURRENT_JDK`, `GH_USERNAME`, `GH_TOKEN_PUBLIC_REPOS_READONLY` and `CI` to the tests, forks a new JVM per test class (`forkEvery = 1`, an SSL context workaround) with up to 4 parallel forks, and declares the fixture directory as an input.

## CI

`.github/workflows/gradle.yml` ("Java CI") on push and PRs to `master` and `[1-9]+.[0-9]+.x`:

1. Checkout, Temurin 25, `gradle/actions/setup-gradle`.
2. `./gradlew check` with `GH_TOKEN_PUBLIC_REPOS_READONLY`, `GH_USERNAME`, `GRADLE_ENTERPRISE_ACCESS_KEY`.
3. JUnit report via `mikepenz/action-junit-report`.
4. On push only: decode `GPG_FILE` to `secring.gpg` and `./gradlew publish` with `SONATYPE_*`, `GPG_*`.

`.github/workflows/release.yml` on a published GitHub release: wrapper validation, `micronaut-projects/github-actions/pre-release`, `./gradlew publishToSonatype closeAndReleaseSonatypeStagingRepository`, `micronaut-projects/github-actions/post-release` (uses `GH_TOKEN`, `MICRONAUT_BUILD_EMAIL`). The release version is derived from the tag (`GITHUB_REF:11`). The latest commit (`[skip ci] Release v8.2.9`) is such a release commit.

`.github/workflows/update-gradle-wrapper.yml` is guarded by `github.repository == 'micronaut-projects/micronaut-project-template'`, so it never runs in this repository (it is synced CI tooling).

Dependency updates are handled by Renovate (`.github/renovate.json`).

## Release-sensitive rules (from `AGENTS.md`)

- Signing is skipped for `-SNAPSHOT` versions and with `skipSigning`; keep it that way.
- Changing plugin IDs, coordinates, generated default versions, POM metadata or docs template assets needs targeted tests and a release-impact note.
- No network calls during configuration; use the existing helpers (`GitHubApiService`, `ExternalURLService`, `PomDownloader`, `VersionParser`).
- Secrets live only in CI/environment variables: `GPG_*`, `SONATYPE_*`, `GRADLE_ENTERPRISE_*`, GitHub tokens.
