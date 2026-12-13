---
title: Cross-cutting conventions
summary: Conventions shared across the eight Micronaut build and tooling repositories - convention plugins, generated default versions, lazy Gradle logic, compile-time generation, binary compatibility, publishing.
order: 50
sources:
  - micronaut-build/architecture.md
  - micronaut-build/interfaces.md
  - micronaut-gradle-plugin/architecture.md
  - micronaut-platform/architecture.md
  - micronaut-sourcegen/architecture.md
  - micronaut-test/architecture.md
  - micronaut-openapi/architecture.md
  - micronaut-json-schema/architecture.md
  - micronaut-starter/architecture.md
---

# Cross-cutting conventions

The system has no authentication or runtime observability story of its own (Launch is stateless; the API's only secrets are `GITHUB_OAUTH_APP_CLIENT_*` and the analytics token, see [micronaut-starter › Interfaces](../micronaut-starter/interfaces.md)). The shared concerns are build conventions.

| Convention | Where it shows up | Source |
|---|---|---|
| Convention plugins from micronaut-build | `buildSrc` in test, openapi, json-schema, sourcegen define `io.micronaut.build.internal.<repo>-module` style plugins on top of `io.micronaut.build.internal.*`; BOM projects apply `io.micronaut.build.internal.bom` | [test](../micronaut-test/architecture.md), [openapi](../micronaut-openapi/architecture.md), [json-schema](../micronaut-json-schema/architecture.md), [sourcegen](../micronaut-sourcegen/architecture.md) |
| BOM per library | `micronaut-test-bom`, `micronaut-openapi-bom`, `micronaut-json-schema-bom`, `micronaut-sourcegen-bom`; the platform imports module BOMs through `boms-*` catalog entries | [platform › Architecture](../micronaut-platform/architecture.md) |
| Version catalog prefixes | `managed-`, `boms-`, `parent-` in the platform; `managed-`/`boms-` also drive BOM generation in micronaut-build | [platform](../micronaut-platform/architecture.md), [build](../micronaut-build/architecture.md) |
| Generated default versions | micronaut-build (`DefaultVersions` from `gradle/libs.versions.toml`) and micronaut-gradle-plugin (`WriteVersions`) bake defaults into plugin jars | [build](../micronaut-build/architecture.md), [gradle-plugin](../micronaut-gradle-plugin/architecture.md) |
| Lazy, configuration-cache-friendly Gradle code | Both plugin suites forbid network work at configuration time (`AGENTS.md`) | [build](../micronaut-build/architecture.md), [gradle-plugin](../micronaut-gradle-plugin/architecture.md) |
| Compile-time generation | openapi, json-schema, sourcegen and test all run as annotation processors / `TypeElementVisitor`s so there is no runtime reflection cost | [openapi](../micronaut-openapi/architecture.md), [sourcegen](../micronaut-sourcegen/architecture.md) |
| Binary compatibility | `binary-compatibility-check` (japicmp) with `config/accepted-api-changes.json` in openapi and json-schema; enabled after a given version in platform | [openapi](../micronaut-openapi/architecture.md), [json-schema](../micronaut-json-schema/architecture.md), [platform](../micronaut-platform/architecture.md) |
| JDK baseline | micronaut-build 8.2.9 needs JDK 25; starter, platform, sourcegen and json-schema CI use Java 25; sourcegen produces Java 17 class files | [build](../micronaut-build/index.md), [starter](../micronaut-starter/architecture.md), [sourcegen](../micronaut-sourcegen/architecture.md) |
| CI and release workflows | `.github/workflows` synced from `micronaut-project-template` (platform, json-schema, gradle-plugin); publication to Sonatype with signing skipped for snapshots | [platform](../micronaut-platform/architecture.md), [build](../micronaut-build/architecture.md) |
| Agent guidance | `AGENTS.md`, `.agents/` and `.clinerules/` in several repositories | [platform](../micronaut-platform/architecture.md), [json-schema](../micronaut-json-schema/architecture.md) |

## Version alignment

micronaut-build injects the core BOM (`micronaut-core-bom`) into every module; micronaut-platform aligns all module BOMs for users; micronaut-gradle-plugin imports the platform BOM into user builds. micronaut-starter pins Micronaut `5.2.8` and core `5.2.25` itself ([starter › Architecture](../micronaut-starter/architecture.md)). Whether the platform build verifies the plugin-suite versions against each other is not determined from the pages read.
