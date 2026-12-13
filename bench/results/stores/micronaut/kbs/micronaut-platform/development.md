---
title: Development
summary: How to build, verify, document and release the Micronaut Platform - Gradle commands, Java 25, CI workflows and the release procedure.
order: 50
sources:
  - AGENTS.md
  - README.md
  - .github/workflows/gradle.yml
  - .github/workflows/release.yml
  - settings.gradle
---

# Development

## Tooling

Gradle wrapper (`gradlew`), Java 25 (CI matrix `['25']`; GraalVM CE setup in `gradle.yml`). `.sdkmanrc` pins the local JDK. Build conventions come from the `io.micronaut.build.shared.settings` plugin 8.2.3; `importMicronautCatalog()` and `addSnapshotRepository()` are enabled in `settings.gradle`.

## Commands

| Goal | Command |
|---|---|
| Full verification | `./gradlew check jacocoReport --no-daemon --continue` |
| BOM / catalog checks | `./gradlew :micronaut-platform:check` |
| Parent POM checks | `./gradlew :micronaut-parent:check` |
| Guide only | `./gradlew publishGuide` (`pG`) |
| Guide + API docs | `./gradlew docs` |

Project names are standardized: `:micronaut-platform` (dir `platform`) and `:micronaut-parent` (dir `parent`); root name is `micronaut-platform-parent`.

## Making a change

1. Edit `gradle/libs.versions.toml` (Renovate does this automatically via `.github/renovate.json`; recent commits are of the form `managed-micronaut-core = "5.2.30"`).
2. If an alias disappears, add an accepted regression with rationale in `platform/build.gradle.kts` and a row in `platform-5.tsv`.
3. Consider entries in `releaseHistory.adoc` / `breaks.adoc`.

## CI (`.github/workflows`)

Synchronized from `micronaut-project-template`; do not edit locally.

- `gradle.yml` ("Java CI"): `check jacocoReport`, optional Sonar, JUnit report, binary-compatibility reports, docs build and GitHub Pages publish on push; then reusable `graalvm-latest.yml` and `python.yml`; `ci-passed` is the required check.
- `publish-snapshot.yml`: daily snapshots. `graalvm-dev.yml`, `sonar-pr.yml`: extra checks.
- `release.yml`: on a published GitHub release (tag `v*`): vulnerability audit (`.github/scripts/vulnerability-audit.sh`), pre-release, `./gradlew docs`, `./gradlew publishToMavenCentral --publishing-type=AUTOMATIC`, SLSA provenance, docs publish, post-release. `central-sync.yml` / `sonatype.yml` handle Maven Central sync.

Secrets referenced (names only): `GRADLE_ENTERPRISE_ACCESS_KEY`, `SONAR_TOKEN`, `GH_TOKEN`, `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_KEY_ID`, `GPG_PASSWORD`, `GPG_FILE`.

The contents of `python.yml` and the Python scripts in `.github/scripts` were not examined in detail.
