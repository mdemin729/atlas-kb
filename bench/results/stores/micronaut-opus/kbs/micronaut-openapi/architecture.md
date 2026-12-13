---
title: Architecture
summary: C4-style view of micronaut-openapi - compile-time spec generation, UI views, AsciiDoc conversion and the OpenAPI-to-Micronaut code generator - plus module dependencies and design decisions.
order: 10
sources:
  - settings.gradle.kts
  - openapi/build.gradle.kts
  - openapi-annotations/build.gradle.kts
  - openapi-common/build.gradle.kts
  - openapi-adoc/build.gradle.kts
  - openapi-generator/build.gradle.kts
  - openapi/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
  - openapi/src/main/java/io/micronaut/openapi/visitor/OpenApiApplicationVisitor.java
---

# Architecture

## What kind of system this is

micronaut-openapi is a **multi-module Java library**. It is not a service and opens no ports. It runs in two places:

1. **Inside the compiler of a user's Micronaut application.** It is a Micronaut annotation-processing extension (`TypeElementVisitor`). It reads controllers, management endpoints and Swagger annotations and writes an OpenAPI 3.0/3.1 YAML or JSON file, plus optional HTML views and AsciiDoc, into the compiled output (`META-INF/swagger/...`).
2. **Inside build tooling**, as a code generator. The `openapi-generator` module turns an OpenAPI definition into Micronaut client or server sources in Java or Kotlin. The Micronaut Gradle plugin is meant to call it (see `src/main/docs/guide/openApiGenerator.adoc`).

The README states why generation happens at compile time: specs are produced "at compilation time ... to save on memory and avoid the need for costly computation at runtime" (`README.md`).

## Context view

```mermaid
flowchart LR
  dev["Application developer"]
  subgraph build["User build (Gradle / Maven, javac / kapt / ksp / groovyc / Python compiler)"]
    proc["micronaut-openapi<br/>compile-time visitors"]
    gen["micronaut-openapi-generator<br/>code generator"]
  end
  app["User Micronaut app sources<br/>controllers, endpoints, Swagger annotations"]
  cfg["openapi.properties / application.yml<br/>system props / -A options"]
  out["META-INF/swagger/*.yml<br/>META-INF/swagger/views/*"]
  spec["OpenAPI definition file"]
  srcs["Generated Micronaut client/server sources"]
  cdn["cdn.jsdelivr.net<br/>(build-time download, browser-time load)"]
  gp["Micronaut Gradle plugin"]

  dev --> app
  app --> proc
  cfg --> proc
  proc --> out
  gp --> gen
  spec --> gen
  gen --> srcs
  out -.->|"views reference JS/CSS"| cdn
```

## Container / module view

The Gradle modules are declared in `settings.gradle.kts`. With `useStandardizedProjectNames = true`, each publishes as `io.micronaut.openapi:micronaut-<dir>` (group from `gradle.properties`).

| Module (dir) | Published artifact | Role | Page |
|---|---|---|---|
| `openapi-annotations` | `micronaut-openapi-annotations` | Extra annotations: `@OpenAPIGroup`, `@OpenAPIInclude`, `@OpenAPIExclude`, `@OpenAPIDecorator`, `@OpenAPIExtraSchema`, `@OpenAPIManagement`, `@OpenAPISecurity`, `@OpenAPIRequest`, `@OpenAPIGroupInfo` | [Annotations, common and AsciiDoc](components/annotations-common-adoc.md) |
| `openapi-common` | `micronaut-openapi-common` | Jackson (3.x, `tools.jackson`) mappers, mixins and (de)serializers for the Swagger model; `OpenApiUtils` | [Annotations, common and AsciiDoc](components/annotations-common-adoc.md) |
| `openapi` | `micronaut-openapi` | The annotation processor: visitors, schema builder, config, post-processing, views | [OpenAPI processor](components/openapi-processor.md), [Views](components/openapi-views.md) |
| `openapi-adoc` | `micronaut-openapi-adoc` | OpenAPI to AsciiDoc via FreeMarker templates | [Annotations, common and AsciiDoc](components/annotations-common-adoc.md) |
| `openapi-generator` | `micronaut-openapi-generator` | Micronaut generators built on `org.openapitools:openapi-generator` | [Code generator](components/openapi-generator.md) |
| `openapi-bom` | `micronaut-openapi-bom` | Maven BOM | — |
| `test-suite-*` | not published | Integration tests (Java/Kotlin kapt/ksp, Spring, JAX-RS, generated client/server) | [Development](development.md) |
| `docs-examples:*` | not published | Examples for the guide in Java, Groovy, Kotlin and Python | [Development](development.md) |

```mermaid
flowchart TD
  ann["micronaut-openapi-annotations<br/>(swagger-annotations, micronaut-core/inject/http API)"]
  common["micronaut-openapi-common<br/>(jackson-databind, jackson-dataformat-yaml, swagger-models)"]
  proc["micronaut-openapi<br/>(processor + views)"]
  adoc["micronaut-openapi-adoc<br/>(freemarker, pegdown, jsoup)"]
  gen["micronaut-openapi-generator<br/>(openapi-generator, swagger-parser)"]
  bom["micronaut-openapi-bom"]

  proc -->|"api"| ann
  proc -->|"api"| common
  proc -.->|"compileOnly, loaded by reflection"| adoc
  adoc -->|"implementation"| common
  bom -.-> proc
  bom -.-> gen
```

`openapi-generator` does not depend on any other module of this repository. It is a separate product that ships from the same repository.

## Key design decisions

| Decision | Where | Why / consequence |
|---|---|---|
| Generate the spec at compile time with Micronaut `TypeElementVisitor`s, not at run time | `openapi/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor` | No run-time reflection or memory cost. Every input (config, environments) must be available to the compiler. This is why config comes from `-A` options, system properties, `openapi.properties` and an `Environment` that is built at compile time. |
| Build a throw-away Micronaut `Environment` during compilation | `ConfigUtils.createEnv`, `openapi/src/main/java/io/micronaut/openapi/visitor/ConfigUtils.java:1416` | Lets `${...}` placeholders, `@Requires(env=...)` and `micronaut.server.context-path` in `application.yml` affect the spec. Environment logging is turned off (`isEnvironmentLoggingEnabled() == false`, from commit f63813e1). |
| Swagger annotations become `RetentionPolicy.SOURCE` | `openapi/src/main/java/io/micronaut/openapi/annotation/transformers/AbstractRetentionPolicyAnnotationTransformer.java` | Swagger metadata does not end up in the application's run-time bean metadata. |
| Assemble the spec in a final `finish()` pass | `OpenApiApplicationVisitor.finish`, `OpenApiApplicationVisitor.java:604` | Controllers are visited in any order. Splitting by group/version, normalisation, removal of unused schemas, merging extra files and writing the output all happen once at the end. Incremental runs skip rewriting when nothing new was visited. |
| Shared static state across visitors | `openapi/src/main/java/io/micronaut/openapi/visitor/Utils.java` (static `endpointInfos`, `allKnownGroups`, ...) | Visitors are separate instances, so they share state through statics and the `VisitorContext`. `releaseCompilationState()` clears it after `finishCompilation`. |
| AsciiDoc is optional and reflective | `writeYamlToFile` probes `Class.forName("io.micronaut.openapi.adoc.OpenApiToAdocConverter")` (`OpenApiApplicationVisitor.java:1036`) | Users add `micronaut-openapi-adoc` to the processor path only if they want it. |
| UI assets downloaded at build time and bundled | `openapi/build.gradle.kts` `RemoteDownloadTask` from `https://cdn.jsdelivr.net` | Views can be served without a CDN for the main JS bundles. Some assets are still loaded from CDNs by the browser (`src/main/docs/guide/openApiViews.adoc`). |
| Patched copies of `org.openapitools.codegen.DefaultCodegen` / `DefaultGenerator` | `openapi-generator/src/main/java/org/openapitools/codegen/` | They shadow the upstream classes with the same fully-qualified names. They add Micronaut behaviour such as `DIVIDE_OPERATIONS_BY_CONTENT_TYPE`. Upgrading `openapi-generator` means these copies have to be reconciled by hand. |
| Supports Java, Groovy, Kotlin (kapt and ksp) and Python sources | `test-suite-*-kotlin-kapt`, `-ksp`, `buildSrc/.../openapi-example-python.gradle.kts` | Visitors use only the language-neutral `io.micronaut.inject.ast` API. |

## Directory layout

| Path | Contents |
|---|---|
| `openapi/src/main/java/io/micronaut/openapi/visitor/` | Visitors and helper utils (schema, params, security, config, files) |
| `openapi/src/main/java/io/micronaut/openapi/visitor/{group,management,security}/` | Group/version model, management/actuator endpoint config, micronaut-security intercept-url config |
| `openapi/src/main/java/io/micronaut/openapi/view/` | View configs (Swagger UI, Redoc, RapiDoc, RapiPDF, OpenAPI Explorer, Scalar) |
| `openapi/src/main/java/io/micronaut/openapi/annotation/{mappers,transformers}/` | Annotation mappers and retention transformers |
| `openapi/src/main/java/io/micronaut/openapi/{javadoc,postprocessors,introspections}/` | Javadoc parsing, post-processors, introspection configs |
| `openapi/src/main/resources/templates/` | HTML templates and themes for views |
| `openapi-generator/src/main/resources/templates/{java,kotlin}-micronaut/` | Mustache templates |
| `openapi-adoc/src/main/resources/template/*.ftl` | FreeMarker templates |
| `buildSrc/` | Convention plugins, `OpenApiGeneratorTask`, `RemoteDownloadTask` |
| `src/main/docs/guide/` | User guide (AsciiDoc) |
| `config/` | Checkstyle and accepted API changes |
