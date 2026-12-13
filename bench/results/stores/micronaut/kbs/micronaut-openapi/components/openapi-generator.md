---
title: openapi-generator — Micronaut client/server code generation
summary: The micronaut-openapi-generator module: four OpenAPI Generator codegens (Java/Kotlin client/server), MicronautCodeGeneratorEntryPoint API and templates.
order: 30
sources:
  - openapi-generator/build.gradle.kts
  - openapi-generator/src/main/java/io/micronaut/openapi/generator/MicronautCodeGeneratorEntryPoint.java
  - openapi-generator/src/main/java/io/micronaut/openapi/generator/JavaMicronautServerCodegen.java
  - buildSrc/src/main/kotlin/io/micronaut/build/internal/openapi/OpenApiGeneratorTask.kt
---

# openapi-generator — Micronaut client/server code generation

Module `openapi-generator` (artifact `io.micronaut.openapi:micronaut-openapi-generator`). It turns an existing OpenAPI definition into Micronaut source code. It is intended to be driven by the external Micronaut Gradle (and Maven) plugin, not used on its own.

## Public surface

Package `io.micronaut.openapi.generator`:

| Class | Role |
|---|---|
| `MicronautCodeGeneratorEntryPoint` | Final entry class. Built via `MicronautCodeGeneratorBuilder`; `generate()` parses the definition URI with `io.swagger.parser.OpenAPIParser` (resolve = true), configures the codegen, and runs `DefaultGenerator`. |
| `MicronautCodeGeneratorBuilder`, `MicronautCodeGeneratorOptionsBuilder`, `GeneratorOptionsBuilder` | Fluent builders for options (language, package names, mappings, `useJakartaEe`, `reactive`, `useSealed`, serialization library, test framework...). |
| `JavaMicronautServerCodegen` (`java-micronaut-server`), `JavaMicronautClientCodegen` (`java-micronaut-client`), `KotlinMicronautServerCodegen` (`kotlin-micronaut-server`), `KotlinMicronautClientCodegen` (`kotlin-micronaut-client`) | Generator names (`NAME` constants). Extend `AbstractMicronautJavaCodegen` / `AbstractMicronautKotlinCodegen`. |
| `MicronautCodeGeneratorEntryPoint.OutputKind` | Which artifact kinds to emit (models, model tests, APIs, API tests, docs, supporting files...). Others default to `false`. |
| `ParameterMapping`, `ResponseBodyMapping`, `SerializationLibraryKind`, `UserParameterMode`, `AuthFilterPatternStyle` | Option value types. |

## How generation works

```mermaid
sequenceDiagram
    participant plugin as Micronaut Gradle plugin
    participant entry as MicronautCodeGeneratorEntryPoint
    participant parser as swagger-parser
    participant codegen as Micronaut codegen
    participant gen as DefaultGenerator
    plugin->>entry: build with options and call generate
    entry->>parser: readLocation(definition URI)
    parser-->>entry: OpenAPI model
    entry->>codegen: setOutputDir and apply options
    entry->>gen: opts(ClientOptInput).generate()
    gen->>codegen: mustache templates java-micronaut or kotlin-micronaut
    codegen-->>plugin: sources in src/main/java or src/main/kotlin
```

Details worth knowing:

- Generation timestamps are hidden so builds are reproducible (`setHideGenerationTimestamp(true)`).
- `URLConnection.setDefaultUseCaches` for `jar`/`file` is controlled by option `useUrlConnectionCache`, to avoid locked jars in daemons.
- Templates live in `openapi-generator/src/main/resources/templates/{java-micronaut,kotlin-micronaut}/{client,server,common}` (Mustache): controller interfaces/implementations, client `api.mustache`, auth filters and configurable authorization classes, models (incl. sealed/oneOf), validation, tests (JUnit, plus Groovy variants for Java).
- `MicronautInlineModelResolver` and `MnSchemaTypeUtil` customize inline-schema naming and types.
- `openapi-generator/src/main/java/org/openapitools/codegen/DefaultCodegen.java` and `DefaultGenerator.java` shadow upstream OpenAPI Generator classes on the classpath.

## Dependencies

`api`: `org.openapitools:openapi-generator`, swagger-parser (v2 and v3), commons-lang3/text/codec/io, evo-inflector, commonmark, guava, slf4j-ext, snakeyaml. Many transitive deps are excluded (jsr305, lombok, jna, various Jackson datatypes) in `openapi-generator/build.gradle.kts`.

## Testing

`test-suite-*` modules run `OpenApiGeneratorTask` (`buildSrc`), which simulates the Gradle plugin: it takes `openApiDefinition`, `generatorKind`, `lang`, `ksp`, `useOneOfInterfaces`, `clientPath`, `clientId`, `auth` and writes sources to `src/main/java` or `src/main/kotlin`, which are then compiled and tested (Java, KAPT, KSP; Spring and JAX-RS variants). `test-suite-generator-util` holds shared helpers. Unit tests use `kotlin-compile-testing`, `javaparser` and Micronaut test fixtures (`testFixtures`).
