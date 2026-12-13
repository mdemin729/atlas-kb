---
title: Flows
summary: End-to-end scenarios across Micronaut build and tooling - building an app with the Gradle plugin and BOM, schema-to-code generation, creating a project with Launch, and how a module repository is built and released.
order: 40
sources:
  - micronaut-gradle-plugin/architecture.md
  - micronaut-gradle-plugin/interfaces.md
  - micronaut-platform/architecture.md
  - micronaut-starter/architecture.md
  - micronaut-starter/interfaces.md
  - micronaut-json-schema/architecture.md
  - micronaut-build/architecture.md
  - micronaut-build/interfaces.md
  - micronaut-openapi/architecture.md
---

# Flows

## 1. An application build resolves versions and generates code

Users apply `io.micronaut.application`; the plugin imports the platform BOM and, when `io.micronaut.openapi` or `io.micronaut.jsonschema` is applied, adds the generator artifact to a dedicated classpath. Per-plugin task detail is in [micronaut-gradle-plugin › Flows](../micronaut-gradle-plugin/flows.md).

```mermaid
sequenceDiagram
    participant dev as Developer build.gradle
    participant gp as micronaut-gradle-plugin
    participant central as Maven Central
    participant plat as micronaut-platform BOM
    participant oag as micronaut-openapi-generator
    participant jsg as micronaut-json-schema-generator
    dev->>gp: apply io.micronaut.application and openapi, jsonschema plugins
    gp->>central: resolve io.micronaut.platform:micronaut-platform
    central-->>gp: BOM aligning module versions
    gp->>central: resolve generator jars on generator classpath
    central-->>gp: oag and jsg
    gp->>oag: generate client or server code from OpenAPI definition
    gp->>jsg: generate types from JSON Schema
    gp-->>dev: sources added to compilation
```

Confirmed by both sides: the BOM, `micronaut-openapi-generator` and `micronaut-json-schema-generator` coordinates ([Integration](integration.md)). The order of tasks inside the plugin is not restated here.

## 2. JSON Schema becomes Java or Kotlin source

```mermaid
sequenceDiagram
    participant plugin as jsonschema Gradle or Maven plugin
    participant gen as json-schema-generator
    participant sg as micronaut-sourcegen
    participant out as Generated source
    plugin->>gen: run records pipeline over schemas
    gen->>sg: build ClassDef RecordDef EnumDef model
    sg->>out: render Java or Kotlin source with Serdeable and JsonSchema
```

Source: [micronaut-json-schema › Architecture](../micronaut-json-schema/architecture.md) (generator emits through `SourceGenerator`), [micronaut-sourcegen › Architecture](../micronaut-sourcegen/architecture.md) (backends selected by language). Generation from Oracle or remote schemas is opt-in.

## 3. Creating a project with Launch or `mn`

```mermaid
sequenceDiagram
    participant user as Developer or UI
    participant api as Launch API starter-api
    participant core as starter-core
    participant analytics as analytics service
    user->>api: GET /create/{type}/{name} with features lang build test
    api->>core: ContextFactory resolves features, ProjectGenerator generates
    core-->>api: rendered files via zip OutputHandler
    api-->>analytics: POST /analytics/report optional
    api-->>user: application/zip
```

The CLI path calls `starter-core` directly with a filesystem output handler. Generated project versions are resolved against `micronaut-platform` ([starter › Interfaces](../micronaut-starter/interfaces.md)). Which Gradle plugin ids the generated build files reference is not determined from the pages read.

## 4. A Micronaut module repository is built, tested and released

```mermaid
sequenceDiagram
    participant repo as Module repo, for example micronaut-test
    participant mb as micronaut-build plugins
    participant dv as develocity.micronaut.io
    participant central as Sonatype and Maven Central
    repo->>mb: apply io.micronaut.build.internal.module and bom
    mb->>repo: add core BOM platform, inject-java processor, test framework deps
    mb->>dv: build scan and remote cache
    mb->>mb: japiCmp against baseline from repo1.maven.org
    mb->>central: sign and publish unless SNAPSHOT or skipSigning
```

Sources: [micronaut-build › Architecture](../micronaut-build/architecture.md) and [Interfaces](../micronaut-build/interfaces.md). Release workflow detail lives in [micronaut-build › Flows](../micronaut-build/flows.md). The platform build then picks up each released `*-bom` ([micronaut-platform › Architecture](../micronaut-platform/architecture.md)).

## 5. Compile-time OpenAPI spec generation

The `micronaut-openapi` processor is loaded by the compiler as a `TypeElementVisitor`, accumulates state in the `VisitorContext` and writes the spec once in `OpenApiApplicationVisitor.finish` to `META-INF/swagger`. It involves no other part of this system, except that micronaut-starter uses it for its own API docs (inferred). See [micronaut-openapi › Flows](../micronaut-openapi/flows.md).
