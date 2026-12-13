---
title: Development
summary: How to build, verify and release micronaut-platform - required JDK/Gradle, Gradle tasks, guide structure, CI workflows, snapshots and repository conventions.
order: 70
sources:
  - AGENTS.md
  - MAINTAINING.md
  - CONTRIBUTING.md
  - .sdkmanrc
  - gradle.properties
  - gradle/wrapper/gradle-wrapper.properties
  - .github/workflows/gradle.yml
  - .github/workflows/release.yml
  - .github/workflows/publish-snapshot.yml
  - .github/workflows/central-sync.yml
  - .github/workflows/python.yml
  - .github/scripts/vulnerability-audit.sh
  - src/main/docs/guide/toc.yml
---

# Development

## Tooling

| Tool | Version | Source |
|---|---|---|
| JDK | 25 (`java=25.0.1-graal` in `.sdkmanrc`; CI uses GraalVM 25 for checks and Temurin 25 for release) | `.sdkmanrc`, `.github/workflows/gradle.yml`, `buildSrc/build.gradle.kts` |
| Gradle | 9.9.3 via wrapper | `gradle/wrapper/gradle-wrapper.properties` |
| micronaut-build | settings plugin 8.2.3, publishing plugin 8.0.1 | `settings.gradle`, `buildSrc/build.gradle.kts` |
| Docker | needed only for `.github/scripts/vulnerability-audit.sh` (OSV-Scanner) | `.github/scripts/vulnerability-audit.sh` |

`gradle.properties` sets the project version (`projectVersion=5.2.10`), group (`io.micronaut.platform`), guide title and `githubSlug`, and enables the build cache with `-Xmx1g`.

## Common commands

From `AGENTS.md`:

| Purpose | Command |
|---|---|
| Full verification (what CI runs) | `./gradlew check jacocoReport --no-daemon --continue` |
| BOM / catalog checks | `./gradlew :micronaut-platform:check` |
| Parent POM checks | `./gradlew :micronaut-parent:check` |
| Guide only | `./gradlew publishGuide` (or `./gradlew pG`) |
| Guide + API docs | `./gradlew docs` |
| Regenerate migration appendix | `./gradlew :micronaut-platform:updatePlatformMigrationImpactAppendix` |
| Inspect the generated catalog | `./gradlew :micronaut-platform:generateCatalogAsToml` then open `platform/build/version-catalog/libs.versions.toml` |
| Inspect the generated parent POM | `./gradlew :micronaut-parent:rewritePomFile` then open `parent/build/publications/parent/pom-default.xml` |

What `check` adds beyond the micronaut-build defaults:
- `:micronaut-platform:verifyPlatformMigrationImpactAppendix` (`platform/build.gradle.kts`)
- root `verifyManagedDependenciesGuide` (`build.gradle`)
- `buildSrc` unit tests run automatically when `buildSrc` is compiled.

## Guide

The guide lives in `src/main/docs/guide/`, and `toc.yml` is the navigation source of truth:

| Section | File | Notes |
|---|---|---|
| Introduction | `introduction.adoc` | How to use the BOM and the catalog |
| Managed Dependencies | `managedDependencies.adoc` | Includes the generated matrix via `{managedDependenciesGuide}` |
| Release History | `releaseHistory.adoc` | Links to GitHub releases |
| Breaking Changes | `breaks.adoc` | 5.0.0 removals and the Kotlin + Maven support change |
| Platform 5 Migration Impact | `platform5MigrationImpact.adoc` | Generated from the TSV, committed |
| Repository | `repository.adoc` | Link to the source |

When a platform version change is user-visible, `AGENTS.md` asks to check whether `releaseHistory.adoc` or `breaks.adoc` needs an entry.

## CI workflows

All files in `.github/workflows/` are synced from `micronaut-project-template`; do not edit them locally (`MAINTAINING.md`, "Files sync").

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR to `master`, `main`, `x.y.x` | `check jacocoReport`, Sonar quality gate, JUnit report, binary-compatibility report upload; on push builds `docs` and publishes to `gh-pages`; then calls native and Python workflows; final job `Java CI passed` is the required check |
| `graalvm-latest.yml`, `graalvm-dev.yml` | called by Java CI / other | Native-image tests (repository has no native tests, details not examined) |
| `python.yml` (Python CI) | called by Java CI | Does nothing unless a project applies `io.micronaut.build.internal.python`; none does here |
| `publish-snapshot.yml` | daily cron (midnight Europe/Paris), manual | `./gradlew publishToSonatype` to snapshots |
| `release.yml` | GitHub release published | Vulnerability audit, pre-release, docs, `publishToMavenCentral`, provenance, assets, docs to pages, post-release |
| `central-sync.yml` | manual with `release_version` | `publishToSonatype closeAndReleaseSonatypeStagingRepository` for a tag |
| `sonatype.yml`, `sonar-pr.yml` | template workflows | Not examined in detail |

### Vulnerability audit
`.github/scripts/vulnerability-audit.sh` applies the CycloneDX Gradle plugin through an init script, runs `./gradlew :cyclonedxBom`, scans `build/reports/cyclonedx/bom.json` with the `ghcr.io/google/osv-scanner` image, and filters results with `.github/scripts/vulnerability-audit-filter.py` (upstream group prefix `io.micronaut`). `VULNERABILITY_AUDIT_ENFORCEMENT=advisory` turns findings into warnings; `release.yml` sets it for milestone/RC tags. An optional `osv-scanner.toml` holds exceptions (none in this repo).

`.github/scripts/generate-platform-bom-sbom.py` builds a CycloneDX SBOM from the platform POM and generated catalog; no workflow in this repository calls it.

## Release process

Summarized from `README.md` and `MAINTAINING.md`:

1. A draft release with the next patch version is maintained automatically from merged PRs.
2. Edit and publish it; the tag must start with `v` (e.g. `v5.2.10`). Mark milestones/RCs as pre-release.
3. `release.yml` publishes to Maven Central. A red run means nothing was published; later-job failures are warnings.
4. Post-release bumps to the next `SNAPSHOT` and rotates milestones; it is not idempotent.

Branches follow Micronaut module conventions: fixes target the default branch, new minor versions use `x.y.x` maintenance branches.

## Pull requests

`.github/PULL_REQUEST_TEMPLATE.md` requires a "Review declaration" (AI use, AI tool, risk tier T0/T1/T2, API or behaviour change). Changes to `buildSrc/**`, `.github/workflows/**`, `.github/scripts/**`, `gradle/wrapper/**` and `settings.gradle*` are always T2 under the organisation rules described in `MAINTAINING.md`. Renovate PRs get their tier from the update type (patch T0, minor T1, major T2).
