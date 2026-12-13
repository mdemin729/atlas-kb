---
title: Containers
summary: C4 level 2 - the eight repositories as parts of the system, grouped into framework build, application build, generators and testing, with a relationship table marked confirmed or inferred.
order: 20
sources:
  - micronaut-build/index.md
  - micronaut-build/interfaces.md
  - micronaut-build/components/settings-plugins.md
  - micronaut-gradle-plugin/interfaces.md
  - micronaut-gradle-plugin/components/minimal-plugin.md
  - micronaut-gradle-plugin/components/generator-and-tooling-plugins.md
  - micronaut-gradle-plugin/development.md
  - micronaut-platform/architecture.md
  - micronaut-platform/interfaces.md
  - micronaut-starter/architecture.md
  - micronaut-starter/interfaces.md
  - micronaut-starter/development.md
  - micronaut-sourcegen/development.md
  - micronaut-test/architecture.md
  - micronaut-test/development.md
  - micronaut-openapi/development.md
  - micronaut-openapi/components/openapi-generator.md
  - micronaut-json-schema/development.md
  - micronaut-json-schema/interfaces.md
---

# Containers

Each source knowledge base describes one repository; here each repository is one container. None of them is a long-running service except the Launch API inside micronaut-starter. Most "containers" are sets of Maven artifacts that run inside someone else's Gradle daemon or compiler, so relationships are almost all **package dependencies** and **plugin applications**, not network calls.

## The parts

| Part | Group | Responsibility | Runs in | Knowledge base |
|---|---|---|---|---|
| micronaut-build | Framework build | Internal Gradle plugin suite (`io.micronaut.build.internal.*`, `io.micronaut.build.shared.settings`) standardising how Micronaut repos compile, test, check, generate BOMs/catalogs, document and publish | Gradle builds of Micronaut repositories | [micronaut-build](../micronaut-build/index.md) |
| micronaut-platform | Framework build / version management | Publishes `io.micronaut.platform:micronaut-platform` (BOM + version catalog) and `io.micronaut.platform:micronaut-parent` (Maven parent POM) | Metadata only | [micronaut-platform](../micronaut-platform/index.md) |
| micronaut-gradle-plugin | Application build | Public Gradle plugins (`io.micronaut.application`, `.library`, `.docker`, `.graalvm`, `.aot`, `.test-resources`, `.openapi`, `.jsonschema`, `.configuration.validation`, `.platform.catalog`, …) for Micronaut apps and libraries | Users' Gradle builds | [micronaut-gradle-plugin](../micronaut-gradle-plugin/index.md) |
| micronaut-starter | Project generation | Generator engine `micronaut-starter-core`, Launch REST API (`launch.micronaut.io`), `mn` CLI | Cloud Run / Lambda / Azure / GCF (API); developer machines (CLI) | [micronaut-starter](../micronaut-starter/index.md) |
| micronaut-sourcegen | Code generation | Language-neutral code model, Java/Kotlin/bytecode backends, `@Builder`/`@Wither`/`@ToString`… processors | javac, KAPT, KSP | [micronaut-sourcegen](../micronaut-sourcegen/index.md) |
| micronaut-openapi | Code generation | Compile-time OpenAPI spec and views; OpenAPI → Micronaut client/server generator | javac/kapt/ksp; Gradle worker | [micronaut-openapi](../micronaut-openapi/index.md) |
| micronaut-json-schema | Code generation / validation | Compile-time JSON Schema generation, runtime validator, schema → bean generator (via sourcegen), configuration validator | javac; app runtime; Gradle/Maven; CI | [micronaut-json-schema](../micronaut-json-schema/index.md) |
| micronaut-test | Testing | `@MicronautTest` extensions for JUnit 5, Spock, Kotest, plus REST-assured, Netty leak and type-pollution tools | Test JVMs | [micronaut-test](../micronaut-test/index.md) |

The grouping is by role. The sources do not document team ownership; all eight repositories live in the `micronaut-projects` GitHub organisation and share CI templates synced from `micronaut-project-template` (see [Cross-cutting concerns](cross-cutting.md)).

## Container diagram: build-time relationships

The first diagram shows who builds whom and who pins whose versions.

```mermaid
flowchart TD
    subgraph fw["Framework build"]
        mb["micronaut-build<br/>io.micronaut.build.internal.*"]
        plat["micronaut-platform<br/>BOM, catalog, parent POM"]
    end
    subgraph libs["Libraries built with micronaut-build"]
        test["micronaut-test"]
        sg["micronaut-sourcegen"]
        oa["micronaut-openapi"]
        js["micronaut-json-schema"]
    end
    gp["micronaut-gradle-plugin"]
    st["micronaut-starter"]

    plat -->|"applies shared.settings, bom, parent"| mb
    test -->|"applies module, bom, parent"| mb
    sg -->|"applies module"| mb
    oa -->|"applies shared.settings, binary-compat"| mb
    js -->|"applies module, parent"| mb
    gp -->|"applies shared.settings"| mb
    st -->|"applies shared.settings"| mb
    mb -->|"adds micronaut-test-spock / junit5,<br/>imports mnTest catalog"| test
    plat -->|"imports *-bom"| test
    plat -->|"imports *-bom"| sg
    plat -->|"imports *-bom"| oa
    plat -->|"imports *-bom"| js
```

## Container diagram: tooling used by application builds

The second diagram shows what an application build pulls in through the public tooling.

```mermaid
flowchart LR
    st["micronaut-starter<br/>Launch API, mn CLI"]
    gp["micronaut-gradle-plugin"]
    plat["micronaut-platform"]
    oa["micronaut-openapi<br/>micronaut-openapi-generator"]
    js["micronaut-json-schema<br/>generator, configuration-validator"]
    sg["micronaut-sourcegen"]
    test["micronaut-test"]

    st -->|"build uses platform BOM"| plat
    st -.->|"pins Micronaut Gradle plugin, inferred"| gp
    st -->|"micronaut-openapi-annotations"| oa
    st -->|"tests use Micronaut Test"| test
    gp -->|"micronautBoms, mn catalog"| plat
    gp -->|"openApiGenerator configuration"| oa
    gp -->|"jsonSchemaGenerator, configurationValidator"| js
    gp -->|"testRuntime adds micronaut-test-*"| test
    js -->|"sourcegen model and backends"| sg
```

## Relationships

Confidence follows the wiki rule: **confirmed** when both sides document the link or one side names the other unambiguously; **inferred** when names line up by convention or only indirectly.

| # | Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|---|
| 1 | Builds with the shared settings, BOM, parent and publishing plugins | micronaut-platform | micronaut-build | Gradle plugins `io.micronaut.build.shared.settings` 8.2.3, `io.micronaut.build.internal.bom`, `…parent`, `…publishing` 8.0.1 | confirmed | [micronaut-platform › Architecture](../micronaut-platform/architecture.md), [micronaut-build › Interfaces](../micronaut-build/interfaces.md) |
| 2 | Builds with the shared plugins | micronaut-test | micronaut-build | `shared.settings` 8.1.2, `internal.parent`, `internal.module` (wrapped), `internal.bom`, `internal.python` | confirmed | [micronaut-test › Development](../micronaut-test/development.md) |
| 3 | Builds with the shared plugins | micronaut-sourcegen | micronaut-build | `shared.settings` 8.1.2, `internal.module`, `internal.common` via local `sourcegen-*` conventions | confirmed | [micronaut-sourcegen › Development](../micronaut-sourcegen/development.md) |
| 4 | Builds with the shared plugins | micronaut-openapi | micronaut-build | `shared.settings` 8.1.5 (imports `mn`, `mnSecurity`, …), `internal.binary-compatibility-check` on `openapi-common` | confirmed | [micronaut-openapi › Development](../micronaut-openapi/development.md) |
| 5 | Builds with the shared plugins | micronaut-json-schema | micronaut-build | `shared.settings` 8.1.5, `internal.parent`, `internal.module`, `internal.python` | confirmed | [micronaut-json-schema › Development](../micronaut-json-schema/development.md) |
| 6 | Uses the shared settings plugin only | micronaut-gradle-plugin | micronaut-build | `shared.settings` 8.0.0; module publishing uses its own `buildSrc` conventions and the Gradle Plugin Portal | confirmed | [micronaut-gradle-plugin › Development](../micronaut-gradle-plugin/development.md) |
| 7 | Uses the shared settings plugin and Micronaut build publishing | micronaut-starter | micronaut-build | `shared.settings` 8.0.0-M18; `published-module` convention "Maven publishing via the Micronaut build plugin" | confirmed | [micronaut-starter › Development](../micronaut-starter/development.md) |
| 8 | Adds Micronaut Test to every module built with it | micronaut-build | micronaut-test | `micronaut-test-spock` (default) or `micronaut-test-junit5` per `testFramework`; `mnTest` catalog from `micronaut-test-bom` | confirmed | [micronaut-build › Interfaces](../micronaut-build/interfaces.md), [micronaut-build › Settings plugins](../micronaut-build/components/settings-plugins.md), [micronaut-test › Architecture](../micronaut-test/architecture.md) |
| 9 | Imports the test BOM | micronaut-platform | micronaut-test | `io.micronaut.test:micronaut-test-bom` 5.2.0 (`boms-*`) | confirmed | [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md), [micronaut-test › Interfaces](../micronaut-test/interfaces.md) |
| 10 | Imports the OpenAPI BOM | micronaut-platform | micronaut-openapi | `io.micronaut.openapi:micronaut-openapi-bom` 7.3.2 | confirmed | [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md), [micronaut-openapi › Interfaces](../micronaut-openapi/interfaces.md) |
| 11 | Imports the JSON Schema BOM | micronaut-platform | micronaut-json-schema | `io.micronaut.jsonschema:micronaut-json-schema-bom` 2.3.1 | confirmed | [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md), [micronaut-json-schema › Interfaces](../micronaut-json-schema/interfaces.md) |
| 12 | Imports the SourceGen BOM | micronaut-platform | micronaut-sourcegen | `io.micronaut.sourcegen:micronaut-sourcegen-bom` 2.2.4 | confirmed | [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md), [micronaut-sourcegen › Interfaces](../micronaut-sourcegen/interfaces.md) |
| 13 | Adds the platform BOM and `mn` catalog to user builds | micronaut-gradle-plugin | micronaut-platform | `platform("io.micronaut.platform:micronaut-platform:<v>")` on `micronautBoms`; settings plugin `io.micronaut.platform.catalog` creates catalog `mn` | confirmed | [micronaut-gradle-plugin › minimal-plugin](../micronaut-gradle-plugin/components/minimal-plugin.md), [micronaut-platform › Architecture](../micronaut-platform/architecture.md) |
| 14 | Runs the OpenAPI code generator | micronaut-gradle-plugin | micronaut-openapi | `io.micronaut.openapi` plugin resolves `micronaut-openapi-generator` into `openApiGeneratorClasspath`, runs it in an isolated worker; adds `micronaut-openapi` to `compileOnly` | confirmed | [micronaut-gradle-plugin › Generator and tooling plugins](../micronaut-gradle-plugin/components/generator-and-tooling-plugins.md), [micronaut-openapi › Code generator](../micronaut-openapi/components/openapi-generator.md) |
| 15 | Runs the JSON Schema source generator | micronaut-gradle-plugin | micronaut-json-schema | `io.micronaut.jsonschema` plugin resolves `micronaut-json-schema-generator` into `jsonSchemaGeneratorClasspath` | confirmed | [micronaut-gradle-plugin › Generator and tooling plugins](../micronaut-gradle-plugin/components/generator-and-tooling-plugins.md) |
| 16 | Runs the configuration validator | micronaut-gradle-plugin | micronaut-json-schema | `io.micronaut.configuration.validation` plugin resolves `micronaut-json-schema-configuration-validator` | confirmed | [micronaut-gradle-plugin › Generator and tooling plugins](../micronaut-gradle-plugin/components/generator-and-tooling-plugins.md), [micronaut-json-schema › Configuration validator](../micronaut-json-schema/components/configuration-validator.md) |
| 17 | Adds test framework integration to user builds | micronaut-gradle-plugin | micronaut-test | `micronaut.testRuntime` adds `micronaut-test-junit5`, `micronaut-test-spock`, `micronaut-test-kotest5` (or `micronaut-test-kotest` for `KOTEST_4`) | confirmed | [micronaut-gradle-plugin › minimal-plugin](../micronaut-gradle-plugin/components/minimal-plugin.md) |
| 18 | Emits generated beans through the sourcegen model | micronaut-json-schema | micronaut-sourcegen | `json-schema-generator` depends on `micronaut-sourcegen-model`, `-generator`, `-generator-java`, `-generator-kotlin`, `-annotations` | confirmed | [micronaut-json-schema › Interfaces](../micronaut-json-schema/interfaces.md), [micronaut-sourcegen › Interfaces](../micronaut-sourcegen/interfaces.md) |
| 19 | Builds against the platform BOM | micronaut-starter | micronaut-platform | `io.micronaut.internal.starter.convention` adds the platform BOM; `micronautVersion=5.2.8` | confirmed | [micronaut-starter › Interfaces](../micronaut-starter/interfaces.md), [micronaut-starter › Development](../micronaut-starter/development.md) |
| 20 | Documents the Launch API with OpenAPI annotations | micronaut-starter | micronaut-openapi | `io.micronaut.openapi:micronaut-openapi-annotations` | confirmed | [micronaut-starter › Interfaces](../micronaut-starter/interfaces.md) |
| 21 | Generates the Launch OpenAPI spec and views at compile time | micronaut-starter | micronaut-openapi | `starter-openapi-module` convention writes `openapi.properties` and passes it to the compiler; shells serve `classpath:META-INF/swagger…`. The processor artifact is not named on the starter side | inferred | [micronaut-starter › Development](../micronaut-starter/development.md), [micronaut-starter › Runtime shells](../micronaut-starter/components/runtime-shells.md), [micronaut-openapi › Interfaces](../micronaut-openapi/interfaces.md) |
| 22 | Tests use Micronaut Test | micronaut-starter | micronaut-test | Spock specs with Micronaut Test (artifact not named) | confirmed | [micronaut-starter › Development](../micronaut-starter/development.md) |
| 23 | Pins the Micronaut Gradle plugin, and generated Gradle projects presumably apply it | micronaut-starter | micronaut-gradle-plugin | `gradle/templates.versions.toml` "pins versions that end up in generated projects and the Micronaut Gradle plugin used by this build". No plugin id or artifact is named | inferred | [micronaut-starter › Development](../micronaut-starter/development.md) |
| 24 | Library repos test with Micronaut Test | micronaut-sourcegen, micronaut-openapi, micronaut-json-schema | micronaut-test | By convention: their modules apply `io.micronaut.build.internal.module`, which adds `micronaut-test-spock`/`-junit5` (relationship 8). Their own pages do not name micronaut-test | inferred | [micronaut-build › Module conventions](../micronaut-build/components/module-conventions.md), [micronaut-sourcegen › Development](../micronaut-sourcegen/development.md), [micronaut-json-schema › Development](../micronaut-json-schema/development.md) |

**Count:** 21 confirmed, 3 inferred.

### Relationships that explicitly do not exist

- **micronaut-build does not consume micronaut-platform.** Its `mn` catalog is imported from `io.micronaut:micronaut-core-bom`, and `importMicronautCatalog(alias)` / `importMicronautCatalogFromGAV` refuse `micronaut-platform` and `micronaut-bom` to avoid cycles ([micronaut-build › Settings plugins](../micronaut-build/components/settings-plugins.md)). It is the other way round: the platform is built *with* micronaut-build.
- **micronaut-openapi's processor does not depend on micronaut-gradle-plugin.** Only the code generator is called by the plugin. The processor runs in any Micronaut compiler, Gradle or Maven ([micronaut-openapi › Architecture](../micronaut-openapi/architecture.md)).
- **micronaut-gradle-plugin does not depend on micronaut-sourcegen.** It only mentions it: when Lombok is found on a processor path, the plugin's warning recommends Micronaut Sourcegen ([micronaut-gradle-plugin › minimal-plugin](../micronaut-gradle-plugin/components/minimal-plugin.md)).

## Where to go next

- Contracts behind each edge, plus unmatched interfaces: [Integration](integration.md).
- End-to-end scenarios across these parts: [Flows](flows.md).
- Shared conventions (shared settings versions, publishing, CI template, version sets): [Cross-cutting concerns](cross-cutting.md).
