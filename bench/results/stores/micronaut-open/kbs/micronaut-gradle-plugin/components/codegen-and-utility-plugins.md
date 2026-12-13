---
title: OpenAPI, JSON Schema, configuration validation, OpenRewrite and catalog plugins
summary: Smaller feature plugins: OpenAPI and JSON Schema code generation, configuration validation tasks, OpenRewrite helper, and the platform version-catalog settings plugin.
order: 50
sources:
  - openapi-plugin/src/main/java/io/micronaut/gradle/openapi/MicronautOpenAPIPlugin.java
  - openapi-plugin/src/main/java/io/micronaut/gradle/openapi/DefaultOpenApiExtension.java
  - jsonschema-plugin/src/main/java/io/micronaut/gradle/jsonschema/DefaultJSONSchemaExtension.java
  - configuration-validation-plugin/src/main/java/io/micronaut/gradle/configuration/validation/MicronautConfigurationValidationPlugin.java
  - platform-catalog-plugin/src/main/java/io/micronaut/gradle/catalog/MicronautCatalogSettingsPlugin.java
  - openrewrite-plugin/build.gradle
---

# OpenAPI, JSON Schema, configuration validation, OpenRewrite and catalog plugins

All except the catalog plugin apply `MicronautBasePlugin` and attach an extension under `micronaut { }`.

## OpenAPI (`io.micronaut.openapi`)

`MicronautOpenAPIPlugin` creates the `openApiGenerator` / `openApiGeneratorClasspath` configurations and the `micronaut.openapi` extension (`DefaultOpenApiExtension`). The generator dependency `io.micronaut.openapi:micronaut-openapi-generator:<version>` is added lazily; `version` defaults to `DefaultVersions.OPENAPI`. Users declare server and client specs (`OpenApiServerSpec`, `OpenApiClientSpec`); each spec registers `generate<Name>OpenApiApis` and `generate<Name>OpenApiModels` tasks (`OpenApiServerGenerator`/`OpenApiClientGenerator`). The module's tests are forced to `maxParallelForks = 1` because the generator uses shared template/classloader state.

## JSON Schema (`io.micronaut.jsonschema`)

Generates Java types from JSON Schema using `io.micronaut.jsonschema:micronaut-json-schema-generator` (configurations `jsonSchemaGenerator`, `jsonSchemaGeneratorClasspath`). Sources can be a URL, a file or a folder, each with its own task (`JsonSchemaUrlGenerator`, `JsonSchemaFileGenerator`, `JsonSchemaFolderGenerator`) executed through Gradle worker `*WorkAction` classes.

## Configuration validation (`io.micronaut.configuration.validation`)

Registers `configurationValidationReport` (`ConfigurationValidationReportTask`) and `configurationValidation` (`ConfigurationValidationTask`, fails the build on invalid configuration) for production, plus extension-defined scenarios (`ConfigurationValidationScenario`). Uses configurations `configurationValidator`, `configurationValidatorClasspath`, `configurationValidatorRuntimeClasspath`, `configurationValidatorTestClasspath`.

## OpenRewrite (`io.micronaut.openrewrite`)

Wraps the OpenRewrite Gradle plugin (`org.openrewrite.rewrite`) for Micronaut migration recipes; it is part of `gradle-plugin`'s `api` dependencies. Source details were not read beyond the build file.

## Platform catalog (`io.micronaut.platform.catalog`)

A **settings** plugin (`MicronautCatalogSettingsPlugin`) that creates a version catalog named `mn` from `io.micronaut.platform:micronaut-platform:<version>`; the version comes from the Gradle property `micronautVersion`. It parses the platform TOML itself (`LenientVersionCatalogParser`, `RichVersionParser`, using `org.tomlj:tomlj`).
