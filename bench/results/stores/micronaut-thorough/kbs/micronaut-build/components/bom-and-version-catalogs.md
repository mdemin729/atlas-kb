---
title: BOM and version catalogs
summary: How MicronautBomPlugin builds a published BOM POM and version catalog from libs.versions.toml, inlines nested catalogs, and how compatibility and POM checks guard it.
order: 30
sources:
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBomPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/compat/MicronautBinaryCompatibilityPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/catalogs/MicronautVersionCatalogUpdatePlugin.java
---

# BOM and version catalogs

Applied via `io.micronaut.build.internal.bom` (`MicronautBomPlugin`). It applies `JavaPlatformPlugin`, `VersionCatalogPlugin`, publishing, dependency-resolution configuration and binary compatibility, and creates the `micronautBom` extension (`MicronautBomExtension`).

## What it produces

- A `pom`-packaged Maven publication (artifact id from `MicronautPlugin.moduleNameOf(project.name)`) generated from the `javaPlatform` component.
- A Gradle version catalog (`.toml`) published as a variant, with the BOM itself listed unless `includeBomInCatalog=false`.

Defaults set in `apply`: `publishCatalog`, `includeBomInCatalog`, `importProjectCatalog`, `inlineNestedCatalogs`, `inferProjectsToInclude` = true; `inlineRegularBOMs` = false; `catalogName` = `libs`.

## Sources of BOM content

| Source | Rule |
|---|---|
| Subprojects | Every root subproject is a BOM entry unless excluded (name contains `bom`, starts with `test-suite`, or has subprojects) or, with inference on, it lacks `MicronautPublishingPlugin`. Version becomes property `micronaut.<main>.version` |
| `gradle/libs.versions.toml` | Libraries whose alias starts with `managed-` get constraints; versions become POM properties via `bomPropertyName`; aliases starting `boms-` are imported as platforms |
| Nested catalogs | Resolved through the `inlinedCatalogs` configuration (attributes `platform` / `version-catalog`) and merged; include/exclude by alias or `prefix*` (`excludedInlinedAliases`, `inlinedAliases`) |
| Regular BOM POMs | Only when `inlineRegularBOMs=true`; parsed with a hand-assembled Maven `DefaultModelBuilder` |
| Inferred dependencies | `inferredManagedDependencies` map module -> alias, versions read from the resolved `bomVersionInference` graph; error if a declared module is not in the graph |

Inlining writes a log to `build/logs/inlining-<millis>.log`; unresolved dependencies are listed there as warnings.

## Checks

- `checkBom` / `checkPom` (`PomChecker`, `PomCheckerUtils`) validate the generated POM against `micronautBom` suppressions.
- Constraints without a version throw `InvalidUserDataException` (`checkVersionConstraint`).
- `checkVersionCatalogCompatibility` (`VersionCatalogCompatibilityCheck`) compares the generated catalog with the previous release's `@toml` and honours `acceptedVersionRegressions` / `acceptedLibraryRegressions`.

## Binary compatibility for libraries

`MicronautBinaryCompatibilityPlugin` registers `findBaseline` (looks up the previous version in `https://repo1.maven.org/maven2` through `ExternalURLService`, writes `build/baseline.txt`) and `japiCmp` (japicmp), wired into `check`. Accepted breaks live in `config/accepted-api-changes.json` (`AcceptedApiChangesRule`). Violation transformers ignore internal Micronaut types and bridge/synthetic members. The baseline is resolved in a detached configuration so the project's own previous version can be resolved. `micronaut.build.findBaseline.maxAttempts` controls retries.

## Catalog updates

`MicronautVersionCatalogUpdatePlugin` (root only) registers `updateVersionCatalogs` (rejects alpha/beta/rc/cr/m/preview/b/ea qualifiers, major updates off, minor on), `useLatestVersions` (copies output into `gradle/`; on CI where `CI` is set it copies into the same `gradle` dir too, per the `map/orElse` expression) and a compat `dependencyUpdates` task.
