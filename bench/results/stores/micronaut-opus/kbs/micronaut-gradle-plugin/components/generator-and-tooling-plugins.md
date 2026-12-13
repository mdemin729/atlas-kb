---
title: Generator and tooling plugins
summary: OpenAPI and JSON Schema code generation, configuration validation, OpenRewrite recipes and the Micronaut Platform version-catalog settings plugin — extensions, tasks, defaults and how each loads its tool.
order: 70
sources:
  - openapi-plugin/src/main/java/io/micronaut/gradle/openapi/MicronautOpenAPIPlugin.java
  - openapi-plugin/src/main/java/io/micronaut/gradle/openapi/OpenApiExtension.java
  - openapi-plugin/src/main/java/io/micronaut/gradle/openapi/DefaultOpenApiExtension.java
  - openapi-plugin/src/main/java/io/micronaut/gradle/openapi/tasks/AbstractOpenApiGenerator.java
  - openapi-plugin/build.gradle
  - jsonschema-plugin/src/main/java/io/micronaut/gradle/jsonschema/MicronautJSONSchemaPlugin.java
  - jsonschema-plugin/src/main/java/io/micronaut/gradle/jsonschema/DefaultJSONSchemaExtension.java
  - jsonschema-plugin/src/main/java/io/micronaut/gradle/jsonschema/tasks/AbstractJsonSchemaGenerator.java
  - configuration-validation-plugin/src/main/java/io/micronaut/gradle/configuration/validation/MicronautConfigurationValidationPlugin.java
  - openrewrite-plugin/src/main/java/io/micronaut/gradle/openrewrite/MicronautOpenRewritePlugin.java
  - platform-catalog-plugin/src/main/java/io/micronaut/gradle/catalog/MicronautCatalogSettingsPlugin.java
---

# Generator and tooling plugins

These five plugins are independent of Docker/GraalVM. Each applies `MicronautBasePlugin` (except the settings plugin) and registers a nested extension under `micronaut`.

## Common pattern: user-versioned tool in an isolated classloader

OpenAPI, JSON Schema and configuration validation all follow the same shape:

1. A declarable configuration (`openApiGenerator`, `jsonSchemaGenerator`, `configurationValidator`) receives the tool artifact lazily at `extension.version`.
2. A resolvable `*Classpath` configuration extends it.
3. Tasks take that classpath as `@Classpath` input and run the tool via `WorkerExecutor.classLoaderIsolation` (OpenAPI: `AbstractOpenApiGenerator.java:329`; JSON Schema: `AbstractJsonSchemaGenerator.java:67`).

The generator libraries are only `compileOnly` in this repo (`openapi-plugin/build.gradle`, `jsonschema-plugin/build.gradle`), so the plugin works with whichever generator version the user selects. Defaults come from the generated `DefaultVersions` class (`OPENAPI`, `JSONSCHEMA`), sourced from `micronaut-openapi` and `micronaut-jsonschema` in `gradle/libs.versions.toml`.

## OpenAPI (`io.micronaut.openapi`)

Generates Micronaut server controllers or declarative clients from an OpenAPI definition using `io.micronaut.openapi:micronaut-openapi-generator`.

DSL (`OpenApiExtension`): `micronaut.openapi { version = "…"; server(file) { … }; client(file) { … } }`, plus named overloads `server(name, definition) { }` / `client(name, definition) { }`. Unnamed calls use names `server` and `client`; duplicate names fail.

For each entry `DefaultOpenApiExtension` registers two tasks in group `Micronaut OpenAPI`:

| Task | Generates | Enabled by |
|---|---|---|
| `generate<Name>OpenApiApis` | APIs + supporting files | `generateApis` (default `true`) |
| `generate<Name>OpenApiModels` | Models | `generateModels` (default `true`) |

Output goes to `build/generated/openapi/<taskName>`, whose `src/main/java` (and `src/main/kotlin` with the Kotlin plugin) is added to the `main` source set.

Notable defaults (`configureCommonExtensionDefaults`): `lang=java`, packages `io.micronaut.openapi.api` / `.model` / `io.micronaut.openapi`, `serializationFramework=MICRONAUT_SERDE_JACKSON`, `useReactive=true` (adds `io.projectreactor:reactor-core`), `useBeanValidation=true`, `useJakartaEe=true`, `dateTimeFormat=ZONED_DATETIME`, `lombok=false` (when true, adds Lombok to `compileOnly`). `io.micronaut.openapi:micronaut-openapi` is always added to `compileOnly`. Server-only: `controllerPackage=io.micronaut.openapi.controller`, `useAuth=false`, `aot=false`. Client-only: `clientPath=false`, `basePathSeparator="."`, auth generation flags default to `true`.

Module tests run with `maxParallelForks = 1` because the generator shares template/classloader state.

## JSON Schema (`io.micronaut.jsonschema`)

Generates sources from JSON Schema with `io.micronaut.jsonschema:micronaut-json-schema-generator`.

DSL: `micronaut.jsonschema { version; fromUrl(url) { }; fromFile(fileOrDir) { } }`.

| Input | Task type | Task name |
|---|---|---|
| URL | `JsonSchemaUrlGenerator` | `generatingSourcesFrom<LastPathSegmentWithoutExtension>` |
| Directory | `JsonSchemaFolderGenerator` | same naming from the directory name |
| File | `JsonSchemaFileGenerator` | same naming from the file name |

Defaults: `lang=JAVA`, package `io.micronaut.jsonschema`, output `build/generated-sources/jsonschema/<taskName>`; the `src/main/java` (or `kotlin`) under it is added to `main`. `acceptedUrlPatterns` restricts which URLs may be fetched.

## Configuration validation (`io.micronaut.configuration.validation`)

Validates Micronaut application configuration (and optionally dependency injection) using `io.micronaut.jsonschema:micronaut-json-schema-configuration-validator` (version defaults to `DefaultVersions.JSONSCHEMA`). Since 5.0.0.

Extension `micronaut.configurationValidation` with global settings (`enabled`, `validateDependencyInjection`, `suppressions`, `suppressedInjectionErrors`, `outputDirectory`, `projectBaseDir`, `javaLauncher`, `javaExecutable`) and three scenarios `production`, `run`, `test` (each with `enabled`, `environments`, `deduceEnvironments`, `failOnNotPresent`, `format`, `classpath`, `overrideClasspath`, `resourcesDirs`, `outputDirectory`, suppressions).

| Scenario | Report task | Check task | Wired into |
|---|---|---|---|
| production | `configurationValidationReport` | `configurationValidation` | `check`, `build`, `assemble` |
| run | `runConfigurationValidationReport` | `runConfigurationValidation` | `run` |
| test | `testConfigurationValidationReport` | `testConfigurationValidation` | every `Test` task |

Report tasks write `result.properties` into the scenario output directory; check tasks read it and fail the build. Validator classpaths are `configurationValidatorRuntimeClasspath` (validator + `runtimeClasspath`) and `configurationValidatorTestClasspath` (validator + `testRuntimeClasspath`). Sample: `samples/configuration-validation/basic-app`.

## OpenRewrite (`io.micronaut.openrewrite`)

`MicronautOpenRewritePlugin` applies `org.openrewrite.gradle.RewritePlugin` and creates `micronaut.openrewrite` (`addDefaultRecipes` default `true`, `version` default `+`). When enabled it adds `io.micronaut.openrewrite:micronaut-openrewrite:<version>` to the `rewrite` configuration. The coordinates can be overridden with the system property `mn.openrewrite.recipes.coords`. Running recipes uses the standard OpenRewrite tasks (not defined here).

## Platform catalog (`io.micronaut.platform.catalog`, settings plugin)

`MicronautCatalogSettingsPlugin` is a `Plugin<Settings>` applied in `settings.gradle(.kts)`:

1. Micronaut version = Gradle property `micronautVersion`, else `versions.micronaut` in `gradle/libs.versions.toml` (parsed with `tomlj`), else `IllegalStateException`.
2. After settings evaluation, if no `dependencyResolutionManagement` repositories are declared, adds Maven Central (and Sonatype snapshots for `-SNAPSHOT` versions).
3. Creates version catalog `mn` from `io.micronaut.platform:micronaut-platform:<version>`.
4. For every catalog, if `gradle/<catalogName>-override.versions.toml` exists, applies its `[versions]` entries (strictly/require/prefer/reject) through `LenientVersionCatalogParser`; `[libraries]` entries there only trigger a warning.

The `mn` catalog is what `AutomaticDependency` and `PluginsHelper.findMicronautVersion` look for in projects (see [minimal-plugin](minimal-plugin.md)).
