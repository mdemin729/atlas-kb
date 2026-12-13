---
title: Containers
summary: C4 level 2 of Micronaut build and tooling - the eight repositories grouped by role, with a diagram and a table of every relationship, its mechanism, confidence and evidence.
order: 20
sources:
  - micronaut-build/architecture.md
  - micronaut-build/interfaces.md
  - micronaut-gradle-plugin/architecture.md
  - micronaut-gradle-plugin/interfaces.md
  - micronaut-platform/architecture.md
  - micronaut-platform/interfaces.md
  - micronaut-starter/architecture.md
  - micronaut-starter/components/starter-api.md
  - micronaut-sourcegen/architecture.md
  - micronaut-test/architecture.md
  - micronaut-openapi/architecture.md
  - micronaut-json-schema/architecture.md
---

# Containers

## Grouping

| Group | Part | Responsibility |
|---|---|---|
| Internal build | [micronaut-build](../micronaut-build/index.md) | `io.micronaut.build.internal.*` plugins: compilation, BOM generation, docs, quality, japicmp, publishing for every Micronaut repository (not for end users) |
| User build | [micronaut-gradle-plugin](../micronaut-gradle-plugin/index.md) | `io.micronaut.application`, `docker`, `graalvm`, `aot`, `test-resources`, `openapi`, `jsonschema` and more for end-user builds |
| User build | [micronaut-platform](../micronaut-platform/index.md) | Platform BOM `micronaut-platform`, Gradle version catalog and Maven `micronaut-parent` |
| Generation | [micronaut-starter](../micronaut-starter/index.md) | `mn` CLI and Launch REST API over the `starter-core` generator |
| Generation | [micronaut-sourcegen](../micronaut-sourcegen/index.md) | Language-neutral source/bytecode generation model, `@Builder`, `@Wither`, `@ToString` |
| Generation | [micronaut-openapi](../micronaut-openapi/index.md) | Compile-time OpenAPI spec and UI generation; OpenAPI-to-code generators |
| Generation | [micronaut-json-schema](../micronaut-json-schema/index.md) | Bean-to-schema processor, schema-to-source generator, validators, configuration validator |
| Testing | [micronaut-test](../micronaut-test/index.md) | `@MicronautTest` for JUnit 5, Spock, Kotest; `@MockBean`, `@Sql`, diagnostics, `micronaut-test-bom` |

## Diagram

```mermaid
flowchart TD
    subgraph internal["Internal build"]
        build["micronaut-build"]
    end
    subgraph userbuild["User build"]
        gplugin["micronaut-gradle-plugin"]
        platform["micronaut-platform"]
    end
    subgraph generation["Generation"]
        starter["micronaut-starter"]
        sourcegen["micronaut-sourcegen"]
        openapi["micronaut-openapi"]
        jsonschema["micronaut-json-schema"]
    end
    subgraph testing["Testing"]
        mtest["micronaut-test"]
    end
    build -->|"internal plugins"| platform
    build -->|"internal plugins"| mtest
    build -->|"internal plugins"| openapi
    build -->|"internal plugins"| jsonschema
    build -->|"internal plugins"| sourcegen
    build -.->|"inferred"| gplugin
    build -.->|"inferred"| starter
    build -->|"mnTest catalog, test deps"| mtest
    platform -->|"imports micronaut-test-bom"| mtest
    gplugin -->|"imports BOM"| platform
    starter -->|"BOM"| platform
    gplugin -->|"generator classpath"| openapi
    gplugin -->|"generator classpath"| jsonschema
    jsonschema -->|"SourceGenerator"| sourcegen
    starter -.->|"inferred: OpenAPI docs"| openapi
```

## Relationships

| Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|
| Test framework deps and `mnTest` catalog | micronaut-build | micronaut-test | Maven: `io.micronaut.test:micronaut-test-spock`, `-junit5`, `-test-bom` | confirmed | [build › Interfaces](../micronaut-build/interfaces.md), [test › Architecture](../micronaut-test/architecture.md) |
| BOM import | micronaut-platform | micronaut-test | Maven BOM `io.micronaut.test:micronaut-test-bom` | confirmed | [platform › Interfaces](../micronaut-platform/interfaces.md), [test › Architecture](../micronaut-test/architecture.md) |
| BOM import in user builds, `mn` catalog source | micronaut-gradle-plugin | micronaut-platform | Maven `io.micronaut.platform:micronaut-platform` | confirmed | [gradle-plugin › Interfaces](../micronaut-gradle-plugin/interfaces.md) |
| Generator classpath for `io.micronaut.openapi` | micronaut-gradle-plugin | micronaut-openapi | Maven `micronaut-openapi-generator`; plugin calls `MicronautCodeGeneratorEntryPoint` | confirmed | [gradle-plugin › Interfaces](../micronaut-gradle-plugin/interfaces.md), [openapi › Architecture](../micronaut-openapi/architecture.md) |
| Generator classpath for `io.micronaut.jsonschema` | micronaut-gradle-plugin | micronaut-json-schema | Maven `micronaut-json-schema-generator` | confirmed | [gradle-plugin › Interfaces](../micronaut-gradle-plugin/interfaces.md) |
| Schema-to-source emission | micronaut-json-schema | micronaut-sourcegen | Maven `micronaut-sourcegen-generator`; `SourceGenerator` builds `ClassDef`/`RecordDef` | confirmed | [json-schema › Architecture](../micronaut-json-schema/architecture.md), [sourcegen › Architecture](../micronaut-sourcegen/architecture.md) |
| BOM to resolve versions | micronaut-starter | micronaut-platform | Maven `io.micronaut.platform:micronaut-platform` | confirmed | [starter › Interfaces](../micronaut-starter/interfaces.md) |
| Shared settings plugin builds the BOM | micronaut-platform | micronaut-build | Gradle plugin `io.micronaut.build.shared.settings` (8.2.3), `io.micronaut.build.internal.bom` | confirmed | [platform › Architecture](../micronaut-platform/architecture.md), [build › Interfaces](../micronaut-build/interfaces.md) |
| Convention plugins | micronaut-test, micronaut-openapi, micronaut-json-schema, micronaut-sourcegen | micronaut-build | Gradle plugin ids `io.micronaut.build.internal.*` in `buildSrc` | confirmed (consumer names the ids; build does not list its consumers) | [test](../micronaut-test/architecture.md), [openapi](../micronaut-openapi/architecture.md), [json-schema](../micronaut-json-schema/architecture.md), [sourcegen](../micronaut-sourcegen/architecture.md) |
| Build conventions | micronaut-gradle-plugin | micronaut-build | Index states "Micronaut Build conventions"; plugin id not shown in pages read | inferred | [gradle-plugin › index](../micronaut-gradle-plugin/index.md) |
| Build conventions | micronaut-starter | micronaut-build | Convention plugins `io.micronaut.internal.starter.*` in `buildSrc`; link to micronaut-build not stated | inferred | [starter › Architecture](../micronaut-starter/architecture.md) |
| OpenAPI docs of the Launch API | micronaut-starter | micronaut-openapi | Annotation processor `micronaut-openapi`; named only in starter | inferred | [starter-api](../micronaut-starter/components/starter-api.md) |

## Notes on grouping

- **micronaut-build vs. micronaut-gradle-plugin.** Both are Gradle plugin suites with similar names but different audiences: micronaut-build is internal to Micronaut repositories and is explicitly "not intended to be used in user's projects"; micronaut-gradle-plugin is the public plugin set.
- **micronaut-platform** produces no code; its content is versions, so it sits next to the plugin that imports it.
- **micronaut-sourcegen** is a library used inside annotation processing; its consumers beyond micronaut-json-schema (for example Micronaut core) are outside this system.

See [Integration](integration.md) for contract-level detail and [Flows](flows.md) for end-to-end scenarios.
