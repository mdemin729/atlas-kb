---
title: Flows
summary: End-to-end scenarios across parts - resolving a user build through the Gradle plugin and platform BOM, code generation via the Gradle plugin, compile-time spec generation, project creation in Launch, and platform BOM publication.
order: 40
sources:
  - micronaut-gradle-plugin/architecture.md
  - micronaut-gradle-plugin/interfaces.md
  - micronaut-platform/architecture.md
  - micronaut-build/architecture.md
  - micronaut-build/interfaces.md
  - micronaut-openapi/architecture.md
  - micronaut-json-schema/architecture.md
  - micronaut-starter/architecture.md
  - micronaut-starter/interfaces.md
  - micronaut-test/architecture.md
---

# Flows

Each scenario names the parts it crosses. The internals of each step live in the linked source pages: [gradle-plugin flows](../micronaut-gradle-plugin/flows.md), [build flows](../micronaut-build/flows.md), [openapi flows](../micronaut-openapi/flows.md), [starter flows](../micronaut-starter/flows.md), [test flows](../micronaut-test/flows.md).

## 1. A user build is configured and tested

The application plugin imports the platform BOM, and tests run against `micronaut-test`.

```mermaid
sequenceDiagram
    participant dev as Developer
    participant gp as micronaut-gradle-plugin
    participant plat as micronaut-platform BOM
    participant mt as micronaut-test
    dev->>gp: apply io.micronaut.application
    gp->>plat: import io.micronaut.platform:micronaut-platform at micronaut version
    plat-->>gp: aligned versions of modules including micronaut-test-bom
    gp-->>dev: annotation processors, runtime and test-runtime dependencies, tasks
    dev->>mt: run tests annotated with MicronautTest
    mt-->>dev: ApplicationContext started per test class, MockBean scoped per spec
```

Supported by [gradle-plugin architecture](../micronaut-gradle-plugin/architecture.md), [platform interfaces](../micronaut-platform/interfaces.md) (`micronaut-test-bom` is imported) and [test architecture](../micronaut-test/architecture.md). Which exact test dependency the application plugin adds is not determined from the pages read.

## 2. Code generation from OpenAPI or JSON Schema through the Gradle plugin

```mermaid
sequenceDiagram
    participant dev as Developer
    participant gp as micronaut-gradle-plugin
    participant oa as micronaut-openapi-generator
    participant js as micronaut-json-schema-generator
    participant sg as micronaut-sourcegen
    dev->>gp: apply io.micronaut.openapi
    gp->>oa: add generator to classpath, call MicronautCodeGeneratorEntryPoint
    oa-->>dev: Micronaut client or server sources
    dev->>gp: apply io.micronaut.jsonschema
    gp->>js: add generator to classpath
    js->>sg: build ClassDef and RecordDef models
    sg-->>dev: Java or Kotlin sources
```

The OpenAPI half is documented on both sides ([gradle-plugin interfaces](../micronaut-gradle-plugin/interfaces.md), [openapi architecture](../micronaut-openapi/architecture.md)). The JSON Schema half is documented in the gradle-plugin interfaces and json-schema interfaces; that the JSON Schema generator uses SourceGen is in [json-schema architecture](../micronaut-json-schema/architecture.md). `micronaut-json-schema` also ships its own plugin id `io.micronaut.jsonschema.records` for the records pipeline, separate from the `io.micronaut.jsonschema` plugin; how the two relate is not determined from the pages read.

## 3. Compile-time generation of specs and schemas

```mermaid
sequenceDiagram
    participant dev as Developer
    participant c as Compiler with Micronaut inject
    participant oa as micronaut-openapi processor
    participant js as micronaut-json-schema processor
    dev->>c: compile controllers and JsonSchema beans
    c->>oa: TypeElementVisitor rounds
    oa-->>dev: META-INF/swagger spec and UI views
    c->>js: JsonSchemaVisitor
    js-->>dev: META-INF/schemas schema.json
```

Both processors register `TypeElementVisitor`s with the Micronaut compiler ([openapi architecture](../micronaut-openapi/architecture.md), [json-schema architecture](../micronaut-json-schema/architecture.md)). `micronaut-sourcegen` plugs into the same SPI for `@Builder`-style generation ([sourcegen architecture](../micronaut-sourcegen/architecture.md)). The three do not call each other at compile time as far as the pages show.

## 4. Creating a project with Launch or `mn`

```mermaid
sequenceDiagram
    participant ui as UI or curl
    participant api as starter-api
    participant core as starter-core
    participant an as analytics service
    ui->>api: GET /create/{type}/{name}
    api->>core: resolve features, generate project
    core-->>api: rendered templates
    api-->>ui: application/zip
    api-)an: POST /analytics/report (optional)
```

The CLI path calls `starter-core` directly and writes to the filesystem ([starter architecture](../micronaut-starter/architecture.md), [starter interfaces](../micronaut-starter/interfaces.md)). The analytics call is optional and driven by the `ApplicationGeneratingEvent`.

## 5. Release of the platform

1. A Micronaut module repository publishes its `*-bom` using the `io.micronaut.build.internal.bom` plugin from `micronaut-build`.
2. Maintainers or Renovate change a version in `micronaut-platform`'s `gradle/libs.versions.toml`.
3. The `platform` project (also using `io.micronaut.build.internal.bom`) builds the BOM and catalog; the build fails when a library or version alias disappears versus the previous release, unless it is in `acceptedLibraryRegressions` or `acceptedVersionRegressions`.
4. The release workflow publishes to Maven Central and Sonatype using the publishing plugin logic of `micronaut-build`.

Sources: [platform architecture](../micronaut-platform/architecture.md), [platform interfaces](../micronaut-platform/interfaces.md), [build interfaces](../micronaut-build/interfaces.md). Step 1 is inferred from the module BOMs the platform imports and the build plugin's role; the pages read do not show a module repository's release itself.
