---
title: Micronaut build and tooling
summary: The set of Micronaut repositories that build, generate and test projects - shared build plugins, user Gradle plugins, platform BOM, Starter, SourceGen, OpenAPI, JSON Schema and Micronaut Test.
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

This system is eight repositories that build, generate and test Micronaut projects. They connect through Maven coordinates and Gradle plugin ids, not through running services. The one exception is the Launch API of micronaut-starter. The wiki follows the C4 model: context and container pages here, the component level in the linked knowledge bases.

```mermaid
flowchart LR
    maint["Maintainers and CI"] --> build["micronaut-build"]
    author["Application authors"] --> gplugin["micronaut-gradle-plugin"]
    author --> starter["micronaut-starter"]
    author --> mtest["micronaut-test"]
    gplugin --> platform["micronaut-platform"]
    gplugin --> openapi["micronaut-openapi"]
    gplugin --> jsonschema["micronaut-json-schema"]
    jsonschema --> sourcegen["micronaut-sourcegen"]
    starter --> platform
    platform --> mtest
    build -.->|"conventions for the repositories"| platform
    sys["Maven Central, GitHub, Develocity"]
    build --> sys
```

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| micronaut-build | Internal Gradle plugins standardising compilation, BOMs, docs, quality and publishing for Micronaut repositories | [micronaut-build](../micronaut-build/index.md) |
| micronaut-gradle-plugin | Public Gradle plugins `io.micronaut.application`, `library`, `docker`, `graalvm`, `aot`, `test-resources`, `openapi`, `jsonschema` | [micronaut-gradle-plugin](../micronaut-gradle-plugin/index.md) |
| micronaut-platform | Platform BOM, Gradle version catalog and `micronaut-parent` POM | [micronaut-platform](../micronaut-platform/index.md) |
| micronaut-starter | `mn` CLI and Launch REST API over one project generator | [micronaut-starter](../micronaut-starter/index.md) |
| micronaut-sourcegen | Language-neutral model for generating Java, Kotlin, Groovy source or bytecode; `@Builder` and friends | [micronaut-sourcegen](../micronaut-sourcegen/index.md) |
| micronaut-test | `@MicronautTest` for JUnit 5, Spock, Kotest; `@MockBean`, `@Sql`, diagnostics | [micronaut-test](../micronaut-test/index.md) |
| micronaut-openapi | Compile-time OpenAPI spec and UI generation; OpenAPI-to-code generators | [micronaut-openapi](../micronaut-openapi/index.md) |
| micronaut-json-schema | JSON Schema from beans, types from schemas, validators, configuration validator | [micronaut-json-schema](../micronaut-json-schema/index.md) |

## Pages

- [System context](system-context.md): C4 level 1 - actors, external systems and what crosses the boundary.
- [Containers](containers.md): C4 level 2 - the eight parts grouped by role, with a relationship table and confidence marks.
- [Integration](integration.md): Maven, Gradle plugin, HTTP and SPI contracts, ending with the unmatched interfaces.
- [Flows](flows.md): application build with BOM and generators, schema-to-source, Launch project creation, module release.
- [Cross-cutting conventions](cross-cutting.md): shared build conventions, BOMs, generated versions, binary compatibility, JDK baseline.
