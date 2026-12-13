---
title: Micronaut build and tooling
summary: The set of Micronaut repositories that build, generate and test Micronaut projects - shared build plugins, the Gradle plugin, platform BOM, Starter, source/OpenAPI/JSON Schema generators and test utilities.
order: 0
sources:
  - micronaut-build/index.md
  - micronaut-gradle-plugin/index.md
  - micronaut-platform/index.md
  - micronaut-starter/index.md
  - micronaut-sourcegen/index.md
  - micronaut-test/index.md
  - micronaut-openapi/index.md
  - micronaut-json-schema/index.md
---

# Micronaut build and tooling

This system is eight repositories that build, generate and test Micronaut projects. They are mostly Gradle plugins, BOMs, annotation processors and test libraries that run inside builds. The one deployed service is the Launch API of `micronaut-starter`. This wiki follows the C4 model: context and container levels here, the component level in each source knowledge base.

```mermaid
flowchart LR
    dev["Developers and CI"] --> gplugin["micronaut-gradle-plugin"]
    dev --> starter["micronaut-starter"]
    dev --> mtest["micronaut-test"]
    gplugin --> platform["micronaut-platform"]
    starter --> platform
    gplugin --> openapi["micronaut-openapi"]
    gplugin --> jsonschema["micronaut-json-schema"]
    jsonschema --> sourcegen["micronaut-sourcegen"]
    platform --> mtest
    build["micronaut-build"] -.->|"conventions for repository builds"| platform
    build --> mtest
    platform --> central["Maven Central"]
```

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| `micronaut-build` | Internal Gradle plugin suite for compilation, BOMs, docs, quality, binary compatibility and publishing | [micronaut-build](../micronaut-build/index.md) |
| `micronaut-gradle-plugin` | Official `io.micronaut.*` Gradle plugins for applications and libraries | [micronaut-gradle-plugin](../micronaut-gradle-plugin/index.md) |
| `micronaut-platform` | Platform BOM, version catalog and Maven parent POM | [micronaut-platform](../micronaut-platform/index.md) |
| `micronaut-starter` | `mn` CLI and Launch REST API project generator | [micronaut-starter](../micronaut-starter/index.md) |
| `micronaut-sourcegen` | Language-neutral source and bytecode generation, `@Builder` family | [micronaut-sourcegen](../micronaut-sourcegen/index.md) |
| `micronaut-test` | JUnit 5, Spock, Kotest extensions, `@MockBean`, `@Sql`, diagnostics | [micronaut-test](../micronaut-test/index.md) |
| `micronaut-openapi` | OpenAPI spec generation and client/server code generators | [micronaut-openapi](../micronaut-openapi/index.md) |
| `micronaut-json-schema` | JSON Schema generation, type generation, validation | [micronaut-json-schema](../micronaut-json-schema/index.md) |

## Pages

| Page | Summary |
|---|---|
| [System context](system-context.md) | Users, external systems and what crosses the boundary of the system. |
| [Containers](containers.md) | The eight parts grouped by role, with a confidence-rated relationship table. |
| [Integration](integration.md) | Contracts between parts (artifacts, BOMs, plugin ids, SPIs, Launch API) and the unmatched interfaces. |
| [Flows](flows.md) | Cross-part scenarios: build setup and tests, code generation via the Gradle plugin, compile-time generation, Launch project creation, platform release. |
| [Cross-cutting conventions](cross-cutting.md) | Shared build conventions, BOM-driven versions, compile-time generation, publishing and secrets. |
