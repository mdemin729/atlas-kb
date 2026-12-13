---
title: openapi-generator — Micronaut client/server code generation
summary: The micronaut-openapi-generator module: four OpenAPI Generator codegens (Java/Kotlin client/server), MicronautCodeGeneratorEntryPoint API and templates.
order: 30
sources:
  - openapi-generator/build.gradle.kts
  - openapi-generator/src/main/java/io/micronaut/openapi/generator/MicronautCodeGeneratorEntryPoint.java
  - openapi-generator/src/main/java/io/micronaut/openapi/generator/JavaMicronautServerCodegen.java
  - buildSrc
  - buildSrc/build.gradle.kts
  - buildSrc/src/main/kotlin/io/micronaut/build/internal/openapi/OpenApiGeneratorTask.kt
  - buildSrc/src/main/kotlin/io/micronaut/build/internal/openapi/RemoteDownloadTask.kt
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.openapi-java-generator-test-suite.gradle.kts
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.openapi-example-base.gradle.kts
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

`test-suite-*` modules run `OpenApiGeneratorTask` (`buildSrc`), which simulates the Gradle plugin, then compile and test the generated sources (Java, KAPT, KSP; Spring and JAX-RS variants). `test-suite-generator-util` holds shared helpers, including the `io.micronaut.openapi.testsuite.GeneratorMain` class the task launches. Unit tests use `kotlin-compile-testing`, `javaparser` and Micronaut test fixtures (`testFixtures`). Details of the task are below.

## buildSrc: convention plugins and tasks

`buildSrc` is an included Gradle build (`kotlin-dsl` plugin, `buildSrc/build.gradle.kts`) that supplies the build logic of the whole repository. It depends on the Micronaut Gradle plugin, `micronaut-shared-settings` and `io.micronaut.build.internal:micronaut-kotlin-build-plugins` (version from the Gradle property `micronaut-build-version`). `buildSrc/settings.gradle.kts` only exposes `../gradle/libs.versions.toml` as the `libs` catalog. Two task classes live in `buildSrc/src/main/kotlin/io/micronaut/build/internal/openapi/`, and twelve precompiled script plugins in `buildSrc/src/main/kotlin/`.

### Convention plugins

| Plugin id suffix (`io.micronaut.build.internal.`) | What it does | Used by |
|---|---|---|
| `openapi-base` | `mavenCentral()`, JUnit Platform for all `Test` tasks, full exception format in test logs. | Applied by the plugins below. |
| `openapi-module` | `openapi-base` + `io.micronaut.build.internal.module`, adds `google()` repo and `micronaut-module-info`; parent module id `micronaut-openapi-annotations`. | Published modules such as the processor. |
| `openapi-simple-module` | `openapi-base` + `base-module` + `java-test-fixtures`, with the test-fixture variants skipped from the published Java component; same parent module id. | `openapi-annotations`, `openapi-common`. |
| `openapi-test-java` | `openapi-base` + `java-library` only. | Plain Java test projects. |
| `openapi-java-generator-test-suite`, `openapi-kotlin-kapt-generator-test-suite`, `openapi-kotlin-ksp-generator-test-suite` | Micronaut minimal application (Netty, JUnit 5) that registers a `generateOpenApi` task of type `OpenApiGeneratorTask` and adds its output directories to the main and test source sets. | `test-suite-*` projects (see below). |
| `openapi-example-base` | Shared setup of the `docs-examples` projects. | [docs-examples](docs-examples.md). |
| `openapi-example-java`, `-kotlin`, `-groovy`, `-python` | Per-language wiring of the processor into the examples. | [docs-examples](docs-examples.md). |

The three generator test-suite plugins are near copies and differ in the defaults they pass to `generateOpenApi`:

| Plugin | `lang` | `ksp` | `auth` |
|---|---|---|---|
| Java | `java` | `false` | unset (task default `false`) |
| Kotlin KAPT | `kotlin` | `false` | `true` |
| Kotlin KSP | `kotlin` | `true` | unset |

Common defaults: `generatedAnnotation = true`, `clientId = "myClient"`, `clientPath = true`, `useOneOfInterfaces = false`, `generatorKind` `client`, definition `petstore.json` in the project directory, output in `build/generated/openapi`, output kinds `models, apis, apiDocs, modelDocs, supportingFiles, modelTests, apiTests`. Each plugin creates a resolvable-only `openapiGenerator` configuration holding `project(":test-suite-generator-util")`; that is the classpath of the generator process. A constraint pins `micronaut-http-client` to the platform version. A test suite can override any convention (the kind, the definition file, mappings), since they are set with `convention(...)`.

### `OpenApiGeneratorTask`

`buildSrc/src/main/kotlin/io/micronaut/build/internal/openapi/OpenApiGeneratorTask.kt` is the stand-in for the real Micronaut Gradle plugin. It does not call the generator in the Gradle JVM. Its `execute()` creates the main and test source directories, then runs `ExecOperations.javaexec` with main class `io.micronaut.openapi.testsuite.GeneratorMain` on the task's `classpath`. All parameters are passed as positional string arguments, in this fixed order: `generatorKind`, definition URI, output directory, `outputKinds` joined by commas, `parameterMappings` and `responseBodyMappings` (the `toString()` of the map lists), `lang` upper-cased, `generatedAnnotation`, `ksp`, `clientPath`, `useOneOfInterfaces`, `nameMapping`, `clientId`, `apiNamePrefix`, `apiNameSuffix`, `modelNamePrefix`, `modelNameSuffix` (empty string when unset) and `auth` (default `false`). Adding a task input therefore requires changing `GeneratorMain` in step.

The generated source directory is `<outputDirectory>/src/main/java` when `lang` is `JAVA` (case-insensitive), otherwise `src/main/kotlin`; the test directory is the matching `src/test/...` one. Both are `@Internal`; the declared task output is the whole `outputDirectory`. `openApiDefinition` is an `@InputFile` with `PathSensitivity.NONE`, so only its content, not its location, affects up-to-date checks.

### `RemoteDownloadTask`

`RemoteDownloadTask.kt` is a `@CacheableTask` with inputs `baseUrl`, `contentPath`, `outputPath` and output `outputDirectory`. `download()` appends a missing trailing `/` to the base URL, issues one HTTP GET with the JDK `HttpClient` and streams the body to `outputDirectory/outputPath`, creating parent directories. Any exception is rethrown as `GradleException("Unable to download file", e)`. It does not check the HTTP status code, so a non-200 response body would be saved as the file. The processor build uses it to fetch the UI bundles (Swagger UI, ReDoc, ...) from `cdn.jsdelivr.net` (see [architecture](../architecture.md)).

### Example-project plugins

`openapi-example-base` applies `java-library`, adds the test dependencies (`micronaut-openapi-common`, Micronaut Test JUnit 5, Jupiter, logback), forces `-Duser.country=US -Duser.language=en` and `failFast` on tests, and sets `extra["skipDocumentation"] = true`. The language plugins register the processor differently, which is the main reason they exist:

| Plugin | Processor wiring |
|---|---|
| Java | `annotationProcessor` on `micronaut-inject-java`, `micronaut-validation` and `:micronaut-openapi`; `-parameters` and `-Amicronaut.openapi.project.dir=$projectDir` compiler args. |
| Kotlin | KSP plugin (`io.micronaut.build.internal.kotlin-ksp`); `ksp(...)` on `micronaut-inject-kotlin`, validation and `:micronaut-openapi`. |
| Groovy | `compileOnly` on `micronaut-inject-groovy` and `:micronaut-openapi` (AST transformation style); Spock for tests; `-Dgroovy.parameters=true` and the project dir passed through the Groovy compiler fork JVM args. |
| Python | `id("io.micronaut.build.internal.python")`; the processor is a normal `implementation` dependency because the Python compiler uses the resolved compile classpath as its processor path; `PythonCompile` gets `-Amicronaut.openapi.project.dir`; test property `micronaut.python.pool.enabled=false`. |

The explicit `micronaut.openapi.project.dir` exists because the processor otherwise derives the project directory from the compiler's working directory or a system property, which in a shared Gradle worker daemon belong to whichever project started it first (comment in the Java plugin).
