---
title: Docs generation and migration-impact checks
summary: Root-project tasks that generate the Managed Dependencies guide page and verify the Platform 5 migration impact appendix against accepted regressions.
order: 40
sources:
  - build.gradle
  - buildSrc/src/main/kotlin/io/micronaut/platform/docs/GenerateManagedDependenciesGuide.kt
  - buildSrc/src/main/kotlin/io/micronaut/build/internal/PlatformMigrationImpact.kt
  - platform/build.gradle.kts
  - src/main/docs/guide/toc.yml
---

# Docs generation and migration-impact checks

## Guide

`src/main/docs/guide/` holds AsciiDoc pages listed in `toc.yml`: `introduction`, `managedDependencies`, `releaseHistory`, `breaks`, `platform5MigrationImpact`, `repository`. `toc.yml` must be kept in sync when `.adoc` files are added or renamed (`AGENTS.md`).

## Managed dependencies page

Root `build.gradle` registers `generateManagedDependenciesGuide` (`GenerateManagedDependenciesGuide`). Inputs: root `gradle/libs.versions.toml`, the generated catalog from `:micronaut-platform:generateCatalogAsToml`, the generated parent POM from `:micronaut-parent:rewritePomFile`, the POM template, and the release version. It builds sections "Platform BOMs" (`boms-*`), "Managed standalone libraries" (`managed-*`), "Generated catalog coordinates" and "Parent POM plugin and property versions", validates each and writes `build/generated/docs/managed-dependencies/managedDependencies.adoc`. `PublishGuideTask`s depend on it and receive its path as the `managedDependenciesGuide` property. `verifyManagedDependenciesGuide` is wired into `check`.

## Platform 5 migration impact

`platform/src/main/migration-impact/platform-5.tsv` has columns `releaseLine, surface, id, acceptedRegressionKind, changeType, sourceOrReason, guidance, document, documentationSuppressionReason` (`PlatformMigrationImpact.kt`). Allowed surfaces: version-alias, library-alias, bom-alias, parent-property, other; kinds: version, library, none.

- `updatePlatformMigrationImpactAppendix` (group documentation) regenerates `src/main/docs/guide/platform5MigrationImpact.adoc`.
- `verifyPlatformMigrationImpactAppendix` (part of `:micronaut-platform:check`) parses `acceptedVersionRegressions.add(...)` / `acceptedLibraryRegressions` calls out of `platform/build.gradle.kts` with regexes and requires metadata coverage and an up-to-date appendix.

Consequence: adding an accepted regression requires a TSV row, then regenerating the appendix. Unit tests live in `buildSrc/src/test/kotlin`.
