---
title: Micronaut build and tooling
summary: The build, generation and test tooling of Micronaut - internal build plugins, public Gradle plugins, the Platform BOM, Launch/mn project generator, sourcegen, OpenAPI, JSON Schema and Micronaut Test.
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

This system is everything that **builds, generates and tests** Micronaut projects. It covers two loops:

- **Framework build loop.** Micronaut's own library repositories apply the internal [micronaut-build](../micronaut-build/index.md) plugins for compilation, quality checks, binary-compatibility checks, BOM and catalog generation, docs and Maven Central publishing. [micronaut-platform](../micronaut-platform/index.md) then collects the module BOMs into one tested version set: `io.micronaut.platform:micronaut-platform` (BOM + catalog) and the Maven parent POM `micronaut-parent`.
- **Application loop.** A developer creates a project with Micronaut Launch or the `mn` CLI ([micronaut-starter](../micronaut-starter/index.md)) and builds it with the public [Micronaut Gradle plugins](../micronaut-gradle-plugin/index.md). Those plugins add the platform BOM, the test integration from [micronaut-test](../micronaut-test/index.md), and run the code generators from [micronaut-openapi](../micronaut-openapi/index.md) and [micronaut-json-schema](../micronaut-json-schema/index.md). json-schema in turn emits code through [micronaut-sourcegen](../micronaut-sourcegen/index.md).

Almost all of it runs inside someone else's Gradle daemon, compiler or test JVM. The only deployed service is the Launch API. Parts integrate through Gradle plugin IDs and Maven artifacts, not network calls.

This wiki follows the C4 model: these pages are the context and container levels, and the eight source knowledge bases are the component level.

## System context

```mermaid
flowchart LR
    maint["Framework maintainers"]
    appdev["Application developers"]
    ui["Launch UI"]
    subgraph sys["Micronaut build and tooling"]
        mb["micronaut-build"]
        plat["micronaut-platform"]
        gp["micronaut-gradle-plugin"]
        st["micronaut-starter"]
        libs["sourcegen, openapi,<br/>json-schema, test"]
    end
    central["Maven Central, Plugin Portal"]
    core["Micronaut core and module repos"]
    tools["Docker, GraalVM, AOT,<br/>Test Resources"]

    maint -->|"apply io.micronaut.build.*"| mb
    appdev -->|"mn, Launch"| st
    ui -->|"HTTP"| st
    appdev -->|"apply io.micronaut.application"| gp
    appdev -->|"annotations, @MicronautTest"| libs
    plat -->|"built with"| mb
    libs -->|"built with"| mb
    gp -->|"platform BOM"| plat
    gp -->|"generators, test runtime"| libs
    plat -->|"imports BOMs"| libs
    core -->|"module BOMs"| plat
    sys -->|"publish"| central
    gp -->|"drive"| tools
```

Details: [System context](system-context.md) and [Containers](containers.md).

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| micronaut-build | Internal Gradle plugin suite (`io.micronaut.build.internal.*`, `io.micronaut.build.shared.settings`) that standardises how Micronaut repos build, test, document, generate BOMs/catalogs and publish | [micronaut-build](../micronaut-build/index.md) |
| micronaut-platform | Publishes the Micronaut Platform BOM + version catalog and the `micronaut-parent` Maven POM from one `libs.versions.toml` | [micronaut-platform](../micronaut-platform/index.md) |
| micronaut-gradle-plugin | Public Gradle plugins for Micronaut apps and libraries: BOM, processors, Docker, GraalVM, AOT, CRaC, Test Resources, OpenAPI/JSON Schema generation, configuration validation | [micronaut-gradle-plugin](../micronaut-gradle-plugin/index.md) |
| micronaut-starter | Project generator engine behind the Launch REST API (`launch.micronaut.io`) and the `mn` CLI | [micronaut-starter](../micronaut-starter/index.md) |
| micronaut-sourcegen | Compile-time code generation: language-neutral model, Java/Kotlin/bytecode backends, `@Builder`, `@Wither`, `@ToString`, … | [micronaut-sourcegen](../micronaut-sourcegen/index.md) |
| micronaut-openapi | Compile-time OpenAPI spec, views and AsciiDoc; OpenAPI → Micronaut client/server generator | [micronaut-openapi](../micronaut-openapi/index.md) |
| micronaut-json-schema | JSON Schema generation from beans, runtime validation, schema → bean generation, configuration validation | [micronaut-json-schema](../micronaut-json-schema/index.md) |
| micronaut-test | `@MicronautTest` for JUnit 5, Spock and Kotest, plus mocks, test properties, `@Sql`, leak and type-pollution tools | [micronaut-test](../micronaut-test/index.md) |

## Pages

- [System context](system-context.md): C4 level 1 for Micronaut build and tooling. Covers who uses it (framework maintainers, application developers, Launch UI), which external systems it depends on, and what crosses the boundary.
- [Containers](containers.md): C4 level 2. Shows the eight repositories as parts of the system, grouped into framework build, application build, generators and testing, with a relationship table marked confirmed or inferred.
- [Integration](integration.md): contracts between the repos (Gradle plugin IDs, BOMs and catalogs, tool artifacts, shared libraries, generated-file conventions and HTTP APIs), plus every unmatched interface.
- [Flows](flows.md): end-to-end scenarios that cross repo boundaries. Covers a tooling release reaching the platform, generating and building a new app, OpenAPI and JSON Schema code generation, and configuration validation.
- [Cross-cutting concerns](cross-cutting.md): conventions shared by all eight repos. Covers micronaut-build shared settings versions, project naming, catalogs, publishing and CI, quality gates, compile-time design rules, and the version snapshot and skew.
- [Glossary](glossary.md): terms that mean something specific across the repos, such as BOM vs catalog, the two `mn` catalogs, `managed-`/`boms-` aliases, `DefaultVersions`, processor path, Launch and similar-looking plugin IDs.
