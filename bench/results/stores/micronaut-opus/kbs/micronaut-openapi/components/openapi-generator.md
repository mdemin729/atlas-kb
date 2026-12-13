---
title: Code generator (micronaut-openapi-generator)
summary: The OpenAPI-to-Micronaut source generator - builder API, the four codegens (java/kotlin x client/server), Mustache templates, options, and the patched openapi-generator classes.
order: 50
sources:
  - openapi-generator/build.gradle.kts
  - openapi-generator/src/main/java/io/micronaut/openapi/generator/MicronautCodeGeneratorEntryPoint.java
  - openapi-generator/src/main/java/io/micronaut/openapi/generator/AbstractMicronautJavaCodegen.java
  - openapi-generator/src/main/java/io/micronaut/openapi/generator/AbstractMicronautKotlinCodegen.java
  - openapi-generator/src/main/java/org/openapitools/codegen/DefaultCodegen.java
  - openapi-generator/src/main/resources/templates
  - test-suite-generator-util/src/main/java/io/micronaut/openapi/testsuite/GeneratorMain.java
---

# Code generator (micronaut-openapi-generator)

`openapi-generator` (artifact `io.micronaut.openapi:micronaut-openapi-generator`) goes in the opposite direction from the processor. It reads an OpenAPI definition and writes Micronaut **client** (`@Client` interfaces) or **server** (controller interfaces or abstract classes) sources, plus models, docs and tests, in **Java or Kotlin**. It extends `org.openapitools:openapi-generator` (version `openapi-generator` in `gradle/libs.versions.toml`).

Per `src/main/docs/guide/openApiGenerator.adoc`, users run it through the Micronaut OpenAPI Gradle plugin. Micronaut no longer contributes these generators to upstream OpenAPI Generator. This repository has no CLI `main` of its own. The `GeneratorMain` class in `test-suite-generator-util` exists only to "simulate what the Micronaut OpenAPI Gradle plugin would do" in tests.

## Public API

```java
MicronautCodeGeneratorEntryPoint.builder()
    .withDefinitionFile(uri)
    .withOutputDirectory(dir)
    .withOutputs(OutputKind.MODELS, OutputKind.APIS, ...)
    .withOptions(o -> o.withLang(GeneratorLanguage.JAVA).withApiPackage("...").withReactive(true) ...)
    .forJavaServer(s -> s.withControllerPackage("...").withGenerateImplementationFiles(false))
    .build()
    .generate();
```

| Type | Role |
|---|---|
| `MicronautCodeGeneratorEntryPoint` | Builder and `generate()`. Parses the definition with `OpenAPIParser` (`resolve=true`), configures the codegen, runs `DefaultGenerator` (`MicronautCodeGeneratorEntryPoint.java:92`) |
| `MicronautCodeGeneratorBuilder` | `forJavaClient`, `forJavaServer`, `forKotlinClient`, `forKotlinServer`, `forCodeGenerator`, `withDefinitionFile`, `withOutputDirectory`, `withOutputs`, `withOptions` |
| `MicronautCodeGeneratorOptionsBuilder` | Common options (see below). `GeneratorLanguage` = `JAVA` / `KOTLIN` |
| `JavaMicronautClientOptionsBuilder`, `JavaMicronautServerOptionsBuilder`, `Kotlin*OptionsBuilder` | Client options (client id, auth, base path ...) and server options (controller package, implementation files, authentication, KSP ...) |
| `OutputKind` | `MODELS`, `MODEL_TESTS`, `MODEL_DOCS`, `APIS`, `API_TESTS`, `API_DOCS`, `SUPPORTING_FILES`. Matched by enum name or by openapi-generator property name (`OutputKind.of`) |
| `ParameterMapping`, `ResponseBodyMapping` | Map spec parameters or response headers to custom types, for example `io.micronaut.data.model.Pageable` / `Page` (see `test-suite-server-generator-java/build.gradle.kts`) |
| `SerializationLibraryKind` | `JACKSON`, `MICRONAUT_SERDE_JACKSON` (default) |
| `TestFramework` | `JUNIT5`, `SPOCK` (enum in the entry point) |

## Generators

| Class | `getName()` | Base | Templates |
|---|---|---|---|
| `JavaMicronautClientCodegen` | `java-micronaut-client` | `AbstractMicronautJavaCodegen` → upstream `AbstractJavaCodegen` | `templates/java-micronaut/{client,common}` |
| `JavaMicronautServerCodegen` | `java-micronaut-server` | `AbstractMicronautJavaCodegen` | `templates/java-micronaut/{server,common}` |
| `KotlinMicronautClientCodegen` | `kotlin-micronaut-client` | `AbstractMicronautKotlinCodegen` → upstream `AbstractKotlinCodegen` | `templates/kotlin-micronaut/{client,common}` |
| `KotlinMicronautServerCodegen` | `kotlin-micronaut-server` | `AbstractMicronautKotlinCodegen` | `templates/kotlin-micronaut/{server,common}` |

The template roots are set in `AbstractMicronautJavaCodegen.java:240` and `AbstractMicronautKotlinCodegen.java:317`. Templates include `api.mustache`, `controller-interface.mustache` / `controller-implementation.mustache`, `model/pojo.mustache`, `openapi-generator/src/main/resources/templates/java-micronaut/common/model/sealed.mustache`, `oneof_interface.mustache`, client `auth/*` (an `AuthorizationFilter` with API-key and HTTP-basic configs), `application.yml.mustache`, `logback.xml.mustache` and test templates (JUnit5 or Spock/Groovy for Java).

## Options of note

Options are applied in `configureOptions` (`MicronautCodeGeneratorEntryPoint.java:128`). Java and Kotlin get almost the same set:

- Packages: `invokerPackage`, `apiPackage`, `modelPackage`, `artifactId`.
- Mappings passed through to openapi-generator: `schemaMapping`, `importMapping`, `nameMapping`, `typeMapping`, `enumNameMapping`, `modelNameMapping`, `inlineSchemaNameMapping`, `inlineSchemaOption`, `openapiNormalizer`.
- Naming: `apiNamePrefix/Suffix`, `modelNamePrefix/Suffix`, `removeOperationIdPrefix*`.
- Style: `reactive`, `optional` (Java only), `beanValidation`, `useSealed`, `useOneOfInterfaces`, `useJakartaEe`, `generateHttpResponseAlways` / `WhereRequired` / `OnlyForMultipleStatuses`, `generateControllerAsAbstract`, `generateSwaggerAnnotations`, `jsonIncludeAlwaysForRequiredFields`, `requiredPropertiesInConstructor` (Java), `useEnumCaseInsensitive`, `enumUnknownDefaultCase`, `dateTimeFormat`, `implicitHeaders` / `implicitHeadersRegex`, additional type annotations.
- `useUrlConnectionCache` sets `URLConnection.setDefaultUseCaches` for `jar` and `file` (default false). Generation timestamps are always hidden so builds are reproducible.

## Internal structure

- `AbstractMicronautJavaCodegen` and `AbstractMicronautKotlinCodegen` (2,000+ lines each) contain the Micronaut-specific model and operation post-processing: content-type handling for form and multipart, tag normalisation (`normalizedBaseTag`), enum naming, default-value literals (`BigDecimal`, `URI`, ...), parameter and response-body mappings.
- `MicronautInlineModelResolver`, `MnSchemaTypeUtil`, `MicronautUtils`, `Utils`: helpers.
- **Patched upstream classes.** `openapi-generator/src/main/java/org/openapitools/codegen/DefaultCodegen.java` and `DefaultGenerator.java` reuse the upstream package and class names, so they shadow the classes in the `openapi-generator` jar. They reference `io.micronaut.openapi.generator.Utils.DIVIDE_OPERATIONS_BY_CONTENT_TYPE`. Any other differences from upstream were not determined from the repository. When bumping `openapi-generator`, diff these files against the new upstream version.

## Dependency hygiene

`openapi-generator/build.gradle.kts` excludes `micronaut-inject` and `micronaut-inject-java` from the compile and runtime classpaths, plus many transitive libraries of upstream openapi-generator (handlebars `com.github.jknack`, maven resolver, `generex`, `rgxgen`, `jna`, `commons-cli`, extra Jackson datatypes, ...). The jar stays small and does not clash with the Gradle plugin's classpath. Jackson 2 (`com.fasterxml.jackson.core:jackson-databind`) is pinned with a constraint because openapi-generator uses Jackson 2. The processor modules use Jackson 3 (`tools.jackson`).

## Tests

- Unit tests in `openapi-generator/src/test` use `kotlin-compile-testing` to compile generated Kotlin.
- `testFixtures` provide the Micronaut runtime APIs that generated code compiles against (HTTP server/client, validation, serde, security-oauth2, data).
- `test-suite-{client,server}-generator-{java,kotlin-kapt,kotlin-ksp}` generate code from a `spec.yaml` with `OpenApiGeneratorTask` (`buildSrc/.../OpenApiGeneratorTask.kt`, which `javaexec`s `GeneratorMain`), compile it and run Spock/JUnit tests against it.
