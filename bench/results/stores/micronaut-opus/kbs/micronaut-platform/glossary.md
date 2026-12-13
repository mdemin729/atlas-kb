---
title: Glossary
summary: Definitions of BOM, version catalog, managed-/parent-/boms- prefixes, accepted regressions, inlining, migration impact and other terms used in micronaut-platform.
order: 80
sources:
  - gradle/libs.versions.toml
  - platform/build.gradle.kts
  - buildSrc/src/main/kotlin/io/micronaut/build/internal/PlatformMigrationImpact.kt
  - src/main/docs/guide/introduction.adoc
  - MAINTAINING.md
---

# Glossary

| Term | Meaning in this repository |
|---|---|
| **BOM (Bill of Materials)** | A Maven POM whose `<dependencyManagement>` fixes versions for a set of artifacts. `io.micronaut.platform:micronaut-platform` is the platform BOM; each Micronaut module publishes its own `micronaut-*-bom`. |
| **Micronaut Platform** | The tested combination of Micronaut modules, published as `micronaut-platform` (BOM + catalog) and `micronaut-parent`. Successor of the Micronaut 3 `io.micronaut:micronaut-bom` (`src/main/docs/guide/introduction.adoc`). |
| **Micronaut Core BOM** | `io.micronaut:micronaut-core-bom`, published by micronaut-core and imported here; manages only core artifacts. |
| **Version catalog** | Gradle's TOML-based alias file. The platform publishes one under the same coordinates as the BOM; users typically name it `mn` (`mn.micronaut.data.jdbc`). |
| **`managed-` prefix** | Catalog entries (versions and libraries) that appear in the platform BOM. `managed-micronaut-<x>` is the version of module `<x>`. |
| **`boms-` prefix** | Catalog libraries that are BOMs imported into the platform. |
| **`parent-` prefix** | Catalog versions copied into the parent POM as `<name>.version` properties, e.g. `parent-jib-maven-plugin` to `jib-maven-plugin.version`. |
| **Inlining** | Copying the aliases declared by an imported BOM into the generated platform catalog. Controlled by `excludedInlinedAliases` and `excludeFromInlining` in `platform/build.gradle.kts`. |
| **Baseline** | The previously released platform BOM/catalog, against which `checkVersionCatalogCompatibility` and the binary-compatibility check (enabled after 5.0.0) compare. |
| **Accepted regression** | An alias that disappeared from the catalog compared with the baseline and is allowed via `acceptedLibraryRegressions` (library alias) or `acceptedVersionRegressions` (version alias). |
| **`bomAuthorizedGroupIds`** | Suppression allowing a third-party BOM to manage artifacts outside its own group ID (e.g. OpenTelemetry, Zipkin, ojdbc). |
| **Migration impact metadata** | `platform/src/main/migration-impact/platform-5.tsv`: one row per Platform 5 change, with surface, change type, reason and user guidance. |
| **Surface** | Where a change is visible: `version-alias`, `library-alias`, `bom-alias`, `parent-property`, `other`. |
| **Change type** | `removed`, `temporarily-absent`, `moved-or-renamed`, `version-regression`, `library-regression`, `compatibility-regression`, `deprecated-removal`. |
| **Release line** | The platform line a migration-impact row applies to, e.g. `5.0.x`. |
| **Parent POM** | `io.micronaut.platform:micronaut-parent`, which Maven apps use as `<parent>` to get the platform plus plugin management. |
| **POM template / tokens** | `parent/src/pom-template.xml`; text nodes of the form `%%token%%` are replaced by `RewritePom` (only `%%version%%` is used). |
| **Managed dependencies guide** | The generated guide page listing every BOM, standalone library, catalog coordinate and parent property with stable anchors. |
| **micronaut-build** | The external Micronaut Gradle plugin suite (`io.micronaut.build.shared.settings`, `io.micronaut.build.internal.bom`, `.parent`, `.publishing`) that provides most build conventions. |
| **micronaut-project-template** | The template repository from which workflows, `MAINTAINING.md`, checkstyle config and similar files are synced. |
| **Risk tier (T0/T1/T2)** | Organisation-wide PR classification deciding review requirements (`MAINTAINING.md`). |
| **Cliponaut** | GitHub app that classifies PRs/issues and reports the `risk-tier` and `review-policy` checks (`MAINTAINING.md`). |
