---
title: Glossary
summary: Terms used in the Micronaut Platform repo - BOM, managed-/boms-/parent- prefixes, accepted regressions, migration impact.
order: 60
sources:
  - gradle/libs.versions.toml
  - platform/build.gradle.kts
---

# Glossary

| Term | Meaning |
|---|---|
| BOM | Maven Bill of Materials; `micronaut-platform` pins versions for Micronaut modules and third-party libraries |
| `managed-*` | Catalog entries exposed in the BOM; versions become BOM properties |
| `boms-*` | Catalog libraries that are module BOMs imported into the platform BOM |
| `parent-*` | Catalog versions that become `<name>.version` properties in `micronaut-parent` |
| Version catalog | Generated `libs.versions.toml` published for Gradle users |
| Accepted regression | An alias deliberately removed or downgraded vs. the prior release (`acceptedLibraryRegressions`, `acceptedVersionRegressions`) |
| Migration impact | Platform 5 breaking-alias metadata in `platform-5.tsv` rendered into `platform5MigrationImpact.adoc` |
| Inlining | The BOM plugin copying entries of imported BOMs into the catalog; some aliases are excluded (`excludeFromInlining`) |
| Project template | `micronaut-project-template`, source of the synchronized `.github` files |
