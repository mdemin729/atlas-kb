---
title: Runtime flows
summary: Sequence diagrams for the three main scenarios - compile-time spec generation, grouped/versioned output, and OpenAPI-to-code generation.
order: 50
sources:
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiApplicationVisitor.java
  - openapi-generator/src/main/java/io/micronaut/openapi/generator/MicronautCodeGeneratorEntryPoint.java
  - openapi/src/main/java/io/micronaut/openapi/view/OpenApiViewConfig.java
---

# Runtime flows

## 1. Compile-time spec generation

```mermaid
sequenceDiagram
    participant javac as Micronaut compiler (inject-java/kotlin/groovy)
    participant app as OpenApiApplicationVisitor
    participant ctrl as OpenApiControllerVisitor
    participant ctx as VisitorContext
    participant fs as Generated resources
    javac->>app: start
    javac->>app: visitClass for OpenAPIDefinition class
    app->>ctx: put base OpenAPI
    javac->>ctrl: visitClass and visitMethod for controllers
    ctrl->>ctx: register EndpointInfo with operations and schemas
    javac->>app: finish
    app->>app: processEndpoints and merge additional files
    app->>app: divide by groups and versions
    app->>fs: write META-INF/swagger yml or json
    app->>fs: render views if enabled
```

`finish` can be called several times (processing rounds); `visitedElements` prevents rewriting when nothing changed (`OpenApiApplicationVisitor.java:621`).

## 2. Groups and versions

Controllers carry `@OpenAPIGroup` and/or Micronaut `@Version`. `divideOpenapiByGroupsAndVersions` builds a map keyed by `(group, version)`; endpoints without a group or version are "common" and copied into every group unless excluded by `@OpenAPIGroup(exclude)`/`commonExclude` group property. Each entry becomes its own spec file named via `calcFinalFilename` (placeholders like `${group}`, `${apiVersion}`, `${version}`), and views link to all of them.

## 3. Code generation from a definition

See the diagram in [openapi-generator](components/openapi-generator.md): the Micronaut Gradle plugin builds a `MicronautCodeGeneratorEntryPoint`, which parses the definition with swagger-parser and runs a Micronaut codegen through `DefaultGenerator`, emitting models, APIs and optional tests.
