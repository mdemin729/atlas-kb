---
title: Architecture
summary: Module map of the micronaut-openapi Gradle monorepo, how compile-time spec generation and code generation fit together, and the design decisions behind them.
order: 10
sources:
  - settings.gradle.kts
  - openapi/build.gradle.kts
  - openapi-generator/build.gradle.kts
  - openapi-common/build.gradle.kts
  - openapi-annotations/build.gradle.kts
  - openapi-adoc/build.gradle.kts
  - docs-examples/example-java
  - docs-examples/example-kotlin
  - docs-examples/example-groovy
  - docs-examples/example-python
  - openapi/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
---

# Architecture

`micronaut-openapi` (Gradle root project `openapi-parent`, group `io.micronaut.openapi`, version 7.3.2 per `gradle.properties`) is a build-time toolkit. It has no server of its own. Its published artifacts run inside the Java/Kotlin/Groovy compiler (annotation processing / KSP / KAPT) or inside a build tool, never in the user's running application, except for the annotation jar.

## Context view

```mermaid
flowchart LR
    dev["Application developer"]
    subgraph repo["micronaut-openapi"]
        proc["micronaut-openapi (compile-time processor)"]
        gen["micronaut-openapi-generator (code generator)"]
    end
    compiler["Micronaut inject-java / inject-kotlin / inject-groovy compiler visitors"]
    gradlePlugin["Micronaut Gradle plugin (external)"]
    swagger["Swagger core / parser libraries"]
    ogen["OpenAPI Generator (org.openapitools.codegen)"]
    cdn["cdn.jsdelivr.net (UI bundles, build time)"]
    out["META-INF/swagger/*.yml and views"]

    dev -->|"annotates controllers, adds dependency"| proc
    compiler -->|"loads TypeElementVisitor via ServiceLoader"| proc
    proc -->|"writes"| out
    gradlePlugin -->|"calls MicronautCodeGeneratorEntryPoint"| gen
    gen -->|"extends DefaultCodegen"| ogen
    proc --> swagger
    gen --> swagger
    cdn -->|"downloadResources task"| proc
```

Users: application developers (spec generation) and the external Micronaut Gradle/Maven plugins (code generation; `src/main/docs/guide/openApiGenerator.adoc` points users to the Gradle plugin rather than the standalone OpenAPI Generator).

## Modules

| Gradle project | Artifact (standardized name) | Responsibility |
|---|---|---|
| `openapi` | `micronaut-openapi` | Annotation processor: `TypeElementVisitor`s build an `OpenAPI` model from controllers, write YAML/JSON and HTML views. See [processor](components/openapi-processor.md). |
| `openapi-annotations` | `micronaut-openapi-annotations` | Micronaut-specific annotations (`@OpenAPIGroup`, `@OpenAPIInclude`, `@OpenAPIExclude`, ...) plus the Swagger annotations as `api`. |
| `openapi-common` | `micronaut-openapi-common` | Shared Jackson (de)serializers/mixins for Swagger models incl. OpenAPI 3.1 variants; `OpenApiUtils`. See [supporting modules](components/supporting-modules.md). |
| `openapi-adoc` | `micronaut-openapi-adoc` | OpenAPI → AsciiDoc converter using FreeMarker templates. |
| `openapi-generator` | `micronaut-openapi-generator` | Java/Kotlin Micronaut client and server code generators built on OpenAPI Generator. See [generator](components/openapi-generator.md). |
| `openapi-bom` | `micronaut-openapi-bom` | Bill of materials (`io.micronaut.build.internal.bom`). |
| `test-suite-*` | not published (assumed) | Generated-code integration tests: client/server generator for Java, Kotlin KAPT and KSP, Spring, JAX-RS. |
| `docs-examples:*` | not published (assumed) | Example apps in Java, Kotlin (kapt/ksp), Groovy and Python used as documentation snippets and tests. `example-java`, `example-kotlin`, `example-groovy` and `example-python` are described in [docs-examples](components/docs-examples.md). |

Dependency shape (from the `build.gradle.kts` files):

```mermaid
flowchart TD
    openapi["openapi"]
    annotations["openapi-annotations"]
    common["openapi-common"]
    adoc["openapi-adoc"]
    generator["openapi-generator"]
    openapi -->|"api"| annotations
    openapi -->|"api"| common
    openapi -.->|"compileOnly"| adoc
    adoc -->|"implementation"| common
    generator -.->|"no project deps"| generator
```

`openapi-generator` depends on no sibling module; it depends on `org.openapitools` `openapi-generator` and `swagger-parser` libraries instead. `openapi-adoc` is `compileOnly` for the processor (used via `AdocModule`), so it is optional at runtime.

## Key design decisions

- **Compile-time generation.** Spec generation happens in the compiler, avoiding runtime reflection and memory cost (`README.md`). Consequence: all behaviour is configured via annotation-processor options / system properties / a properties file (`micronaut.openapi.*`), not runtime beans. See [configuration](components/openapi-processor.md#configuration).
- **ServiceLoader registration.** Visitors, annotation mappers and annotation transformers are registered in `openapi/src/main/resources/META-INF/services/`. The visitors are `OpenApiApplicationVisitor`, `OpenApiControllerVisitor`, `OpenApiEndpointVisitor`, `OpenApiIncludeVisitor`, `OpenApiExcludeVisitor`, `OpenApiJacksonVisitor`, `OpenApiGroupInfoVisitor`, `OpenApiExtraSchemaVisitor`.
- **Whole-spec assembly in `finish`.** Visitors accumulate state in the `VisitorContext`; the document is merged, grouped, post-processed and written once in `OpenApiApplicationVisitor.finish` (and skipped if nothing new was visited).
- **Vendored OpenAPI Generator classes.** `openapi-generator/src/main/java/org/openapitools/codegen/DefaultCodegen.java` and `DefaultGenerator.java` are in-repo copies/overrides of upstream classes, with Micronaut codegens extending them. Micronaut stopped contributing to upstream with Micronaut 3.x (`openApiGenerator.adoc`).
- **Dependency hygiene.** Modules exclude `micronaut-inject`, `micronaut-core-bom`, logback etc. to keep the processor classpath small and avoid clashes with the compiler's own Micronaut version.
- **Binary compatibility.** `openapi-common` applies `io.micronaut.build.internal.binary-compatibility-check`; accepted breaks live in `config/accepted-api-changes.json`.
- **UI bundles are downloaded at build time** from `cdn.jsdelivr.net` by `RemoteDownloadTask` and packed as resources of `openapi` (`openapi/build.gradle.kts`).

## Directory layout

| Path | Contents |
|---|---|
| `openapi/src/main/java/io/micronaut/openapi/visitor` | Visitors and utilities (plus `group`, `management`, `security` subpackages) |
| `.../annotation/mappers`, `.../annotation/transformers` | Micronaut `AnnotationMapper`/`AnnotationTransformer` implementations (retention-policy transformers for Swagger annotations) |
| `.../view`, `.../javadoc`, `.../postprocessors`, `.../introspections` | View configs, Javadoc parsing, spec post-processing, `@Introspected` config for Swagger types |
| `openapi-generator/src/main/resources/templates/{java,kotlin}-micronaut` | Mustache templates |
| `buildSrc` | Convention plugins (`io.micronaut.build.internal.openapi-*`), `OpenApiGeneratorTask`, `RemoteDownloadTask` |
| `src/main/docs/guide` | AsciiDoc user guide |
| `.github/workflows` | CI (see [development](development.md)) |
