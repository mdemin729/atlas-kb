---
title: Interfaces
summary: Published Maven artifacts, compile-time extension points, generator names and the libraries and tools micronaut-openapi consumes.
order: 20
provides:
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi"
    note: Annotation processor generating OpenAPI specs and views
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-annotations"
    note: "@OpenAPIGroup, @OpenAPIInclude and related annotations"
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-common"
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-adoc"
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-generator"
    note: Java/Kotlin Micronaut client and server code generators
  - kind: package
    name: "io.micronaut.openapi:micronaut-openapi-bom"
  - kind: cli
    name: "java-micronaut-server"
    note: OpenAPI Generator name
  - kind: cli
    name: "java-micronaut-client"
  - kind: cli
    name: "kotlin-micronaut-server"
  - kind: cli
    name: "kotlin-micronaut-client"
consumes:
  - kind: package
    name: "io.micronaut:micronaut-core"
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-http"
  - kind: package
    name: "io.micronaut.views:micronaut-views-freemarker"
  - kind: package
    name: "io.swagger.core.v3:swagger-models"
  - kind: package
    name: "io.swagger.core.v3:swagger-annotations"
  - kind: package
    name: "org.openapitools:openapi-generator"
  - kind: package
    name: "io.swagger.parser.v3:swagger-parser"
  - kind: package
    name: "com.fasterxml.jackson.core:jackson-databind"
  - kind: service
    name: "cdn.jsdelivr.net"
    note: Build-time download of Swagger UI, ReDoc, RapiDoc, Scalar etc.
---

# Interfaces

The repository exposes no network endpoints, topics or datastores. Everything is a library, a compile-time extension, or a generator invoked by a build tool. Maven coordinates use group `io.micronaut.openapi` (`gradle.properties`); artifact ids follow the standardized names (`useStandardizedProjectNames` in `settings.gradle.kts`). Group ids for third-party libraries are inferred from imports and catalog aliases (`libs.managed.*`, versions in the Micronaut catalog, not read here); verify before relying on them.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.openapi:micronaut-openapi` | Processor; registers `TypeElementVisitor`, `AnnotationMapper`, `AnnotationTransformer` services | `openapi/build.gradle.kts`, `openapi/src/main/resources/META-INF/services/` |
| package | `io.micronaut.openapi:micronaut-openapi-annotations` | Micronaut OpenAPI annotations | `openapi-annotations/src/main/java/io/micronaut/openapi/annotation/` |
| package | `io.micronaut.openapi:micronaut-openapi-common` | Swagger Jackson (de)serializers, `OpenApiUtils` | `openapi-common/build.gradle.kts` |
| package | `io.micronaut.openapi:micronaut-openapi-adoc` | `OpenApiToAdocConverter` | `openapi-adoc/build.gradle.kts` |
| package | `io.micronaut.openapi:micronaut-openapi-generator` | `MicronautCodeGeneratorEntryPoint` | `openapi-generator/build.gradle.kts` |
| package | `io.micronaut.openapi:micronaut-openapi-bom` | BOM | `openapi-bom/build.gradle.kts` |
| cli | `java-micronaut-server`, `java-micronaut-client`, `kotlin-micronaut-server`, `kotlin-micronaut-client` | Generator names (not a standalone executable; used through the Micronaut Gradle plugin or OpenAPI Generator) | `openapi-generator/src/main/java/io/micronaut/openapi/generator/*Codegen.java` |
| other | `micronaut.openapi.*` options | Processor configuration; see [processor](components/openapi-processor.md#configuration) | `src/main/docs/guide/configuration/availableOptions.adoc` |
| other | `META-INF/swagger/<name>.yml` | Generated spec embedded in the consuming app's output | `OpenApiApplicationVisitor.java` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-core`, `micronaut-inject`, `micronaut-http` | Visitor API, HTTP annotations (`@Controller`, `HttpMethodMapping`) | `openapi/build.gradle.kts`, `openapi-annotations/build.gradle.kts` |
| package | `io.micronaut.views:micronaut-views-freemarker` | FreeMarker for adoc templates | `openapi-adoc/build.gradle.kts` |
| package | `io.swagger.core.v3:swagger-models`, `swagger-annotations` | OpenAPI model and annotations | `openapi-common/build.gradle.kts`, `openapi-annotations/build.gradle.kts` |
| package | `org.openapitools:openapi-generator`, `io.swagger.parser.v3:swagger-parser` | Code generation base and parser | `openapi-generator/build.gradle.kts` |
| package | `com.fasterxml.jackson.core:jackson-databind`, `jackson-dataformat-yaml` | Serialization (some sources import `tools.jackson`, Jackson 3) | `openapi/build.gradle.kts` |
| package | `io.micronaut.security`, `micronaut-management` classes | Referenced by name for security controllers and endpoints; optional | `OpenAPISecurityAnnotationMapper.java` |
| service | `cdn.jsdelivr.net` | Build-time download of UI bundles | `openapi/build.gradle.kts` |
| other | Micronaut Gradle plugin (external) | Caller of the generator | `src/main/docs/guide/openApiGenerator.adoc` |
| other | `micronaut-openapi-generator` input | An OpenAPI definition file/URI | `MicronautCodeGeneratorEntryPoint.java` |
