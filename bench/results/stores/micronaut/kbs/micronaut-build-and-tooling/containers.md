---
title: Containers
summary: C4 level 2 view - the eight repositories grouped by role (build conventions, user-facing plugins, version alignment, generators, test library, project generation) and a confidence-rated table of how they depend on each other.
order: 20
sources:
  - micronaut-build/architecture.md
  - micronaut-build/interfaces.md
  - micronaut-gradle-plugin/architecture.md
  - micronaut-gradle-plugin/interfaces.md
  - micronaut-platform/architecture.md
  - micronaut-platform/interfaces.md
  - micronaut-starter/architecture.md
  - micronaut-sourcegen/architecture.md
  - micronaut-test/architecture.md
  - micronaut-openapi/architecture.md
  - micronaut-json-schema/architecture.md
---

# Containers

## Grouping

```mermaid
flowchart TD
    subgraph internal["Internal build infrastructure"]
        build["micronaut-build"]
    end
    subgraph align["Version alignment"]
        platform["micronaut-platform"]
    end
    subgraph userbuild["User build tooling"]
        gplugin["micronaut-gradle-plugin"]
        starter["micronaut-starter"]
    end
    subgraph gen["Generators"]
        sourcegen["micronaut-sourcegen"]
        openapi["micronaut-openapi"]
        jsonschema["micronaut-json-schema"]
    end
    subgraph testing["Testing"]
        mtest["micronaut-test"]
    end
    build -->|"mnTest catalog, test deps"| mtest
    platform -->|"imports test BOM"| mtest
    platform -.->|"settings plugin"| build
    gplugin -->|"imports BOM"| platform
    starter -->|"BOM"| platform
    gplugin -->|"generator classpath"| openapi
    gplugin -->|"generator classpath"| jsonschema
    jsonschema -->|"emits sources"| sourcegen
```

Not drawn: `micronaut-build` conventions are applied to the build of each other repository (see table).

| Group | Part | Responsibility | Knowledge base |
|---|---|---|---|
| Internal build infrastructure | `micronaut-build` | Plugin suite `io.micronaut.build.internal` standardising compilation, BOMs, docs, quality, binary compatibility and publishing for Micronaut repositories | [micronaut-build](../micronaut-build/index.md) |
| Version alignment | `micronaut-platform` | Publishes `micronaut-platform` BOM, version catalog and `micronaut-parent` POM from `gradle/libs.versions.toml` | [micronaut-platform](../micronaut-platform/index.md) |
| User build tooling | `micronaut-gradle-plugin` | Official `io.micronaut.*` plugins: application/library, docker, graalvm, aot, test-resources, openapi, jsonschema, and others | [micronaut-gradle-plugin](../micronaut-gradle-plugin/index.md) |
| User build tooling | `micronaut-starter` | `mn` CLI and Launch REST API (`launch.micronaut.io`) over the `starter-core` generator | [micronaut-starter](../micronaut-starter/index.md) |
| Generators | `micronaut-sourcegen` | Language-neutral source/bytecode generation model plus `@Builder`, `@Wither`, `@ToString` visitors | [micronaut-sourcegen](../micronaut-sourcegen/index.md) |
| Generators | `micronaut-openapi` | Compile-time OpenAPI spec and UI generation; `micronaut-openapi-generator` client/server code generators | [micronaut-openapi](../micronaut-openapi/index.md) |
| Generators | `micronaut-json-schema` | Bean-to-schema processor, schema-to-source generator, validators, configuration validator | [micronaut-json-schema](../micronaut-json-schema/index.md) |
| Testing | `micronaut-test` | `@MicronautTest` for JUnit 5, Spock, Kotest; `@MockBean`, `@Sql`, diagnostics, `micronaut-test-bom` | [micronaut-test](../micronaut-test/index.md) |

Only `micronaut-starter` (Launch API, deployable as Netty, servlet, Lambda, GCP or Azure function) is a runtime service; all other parts run inside builds ([starter architecture](../micronaut-starter/architecture.md)).

## Relationships

| Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|
| Test deps and `mnTest` catalog | `micronaut-build` | `micronaut-test` | Maven coordinates `micronaut-test-spock`, `micronaut-test-junit5`, `micronaut-test-bom` | confirmed | [build interfaces](../micronaut-build/interfaces.md), [test interfaces](../micronaut-test/interfaces.md) |
| Test BOM import | `micronaut-platform` | `micronaut-test` | `io.micronaut.test:micronaut-test-bom` imported as a `boms-*` entry | confirmed | [platform interfaces](../micronaut-platform/interfaces.md), [test interfaces](../micronaut-test/interfaces.md) |
| Platform BOM import | `micronaut-gradle-plugin` | `micronaut-platform` | `io.micronaut.platform:micronaut-platform` imported into user builds; `mn` catalog source | confirmed | [gradle-plugin interfaces](../micronaut-gradle-plugin/interfaces.md), [platform interfaces](../micronaut-platform/interfaces.md) |
| Platform BOM version resolution | `micronaut-starter` | `micronaut-platform` | `io.micronaut.platform:micronaut-platform` BOM at `micronautVersion` | confirmed | [starter interfaces](../micronaut-starter/interfaces.md) |
| OpenAPI generator on plugin classpath | `micronaut-gradle-plugin` | `micronaut-openapi` | `io.micronaut.openapi:micronaut-openapi-generator`; openapi side says the Gradle plugin calls `MicronautCodeGeneratorEntryPoint` | confirmed | [gradle-plugin interfaces](../micronaut-gradle-plugin/interfaces.md), [openapi architecture](../micronaut-openapi/architecture.md) |
| JSON Schema generator on plugin classpath | `micronaut-gradle-plugin` | `micronaut-json-schema` | `io.micronaut.jsonschema:micronaut-json-schema-generator` | confirmed | [gradle-plugin interfaces](../micronaut-gradle-plugin/interfaces.md), [json-schema interfaces](../micronaut-json-schema/interfaces.md) |
| Generator emits sources via SourceGen | `micronaut-json-schema` | `micronaut-sourcegen` | `io.micronaut.sourcegen:micronaut-sourcegen-generator` and model/backends | confirmed | [json-schema interfaces](../micronaut-json-schema/interfaces.md), [sourcegen interfaces](../micronaut-sourcegen/interfaces.md) |
| Shared settings plugin | `micronaut-platform` | `micronaut-build` | Gradle plugin `io.micronaut.build.shared.settings` 8.2.3 in `settings.gradle`; provides `io.micronaut.build.internal.bom` | confirmed (named by consumer, provider documents the id) | [platform architecture](../micronaut-platform/architecture.md), [build interfaces](../micronaut-build/interfaces.md) |
| Build conventions | `micronaut-test` | `micronaut-build` | `test-bom` uses `io.micronaut.build.internal.bom` | confirmed | [test architecture](../micronaut-test/architecture.md) |
| Build conventions | `micronaut-openapi` | `micronaut-build` | `io.micronaut.build.internal.bom`, `...binary-compatibility-check`, `io.micronaut.build.internal.openapi-*` | confirmed | [openapi architecture](../micronaut-openapi/architecture.md) |
| Build conventions | `micronaut-json-schema` | `micronaut-build` | `micronautBuild.binaryCompatibility`, convention plugins in `buildSrc` | confirmed | [json-schema architecture](../micronaut-json-schema/architecture.md) |
| Build conventions | `micronaut-sourcegen` | `micronaut-build` | "Gradle with Micronaut build plugins"; `buildSrc` plugins named `io.micronaut.build.internal.sourcegen-*` | inferred | [sourcegen index](../micronaut-sourcegen/index.md), [sourcegen architecture](../micronaut-sourcegen/architecture.md) |
| Build conventions | `micronaut-gradle-plugin` | `micronaut-build` | "Micronaut Build conventions" listed as a technology | inferred | [gradle-plugin index](../micronaut-gradle-plugin/index.md) |
| Build conventions | `micronaut-starter` | `micronaut-build` | not determined; only "convention plugins in `buildSrc`" is stated | inferred (weak) | [starter architecture](../micronaut-starter/architecture.md) |
| Starter generator shares engine | `starter-api`, `micronaut-cli` | `starter-core` | project dependencies inside one repository | confirmed | [starter architecture](../micronaut-starter/architecture.md) |
| Processor extension point | `micronaut-sourcegen` | Micronaut core processor | `TypeElementVisitor` SPI, `micronaut-core-processor` | confirmed, but target is outside the system | [sourcegen interfaces](../micronaut-sourcegen/interfaces.md) |

## Notes on direction

- `micronaut-build` is a build-time dependency of the other repositories' own builds, not of their published artifacts, so the table's "Build conventions" rows run from the repository that applies the plugin to the one that provides it.
- `micronaut-platform` consumes the module BOMs of many Micronaut repositories (~70 `boms-*` entries). Whether it also imports `micronaut-openapi-bom`, `micronaut-json-schema-bom` or `micronaut-sourcegen-bom` is not determined from the pages read, because only a subset of the entries is listed ([platform interfaces](../micronaut-platform/interfaces.md)).
- `micronaut-starter` generates projects that use Micronaut build tools; which plugin ids and versions its templates emit is not determined from the pages read.
