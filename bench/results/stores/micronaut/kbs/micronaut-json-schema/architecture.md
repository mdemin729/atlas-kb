---
title: Architecture
summary: Module map of the micronaut-json-schema multi-project Gradle build, how modules depend on each other, key design decisions, and directory layout.
order: 10
sources:
  - settings.gradle
  - json-schema-processor/build.gradle
  - json-schema-generator/build.gradle
  - json-schema-validator/build.gradle.kts
  - json-schema-validator-networknt/build.gradle.kts
  - json-schema-validation/build.gradle.kts
  - json-schema-configuration-validator/build.gradle.kts
  - json-schema-utils/build.gradle.kts
  - json-schema-gradle-plugin/build.gradle
  - json-schema-maven-plugin/build.gradle
---

# Architecture

`micronaut-json-schema` is a multi-module Gradle build (root project `json-schema-parent`, `settings.gradle`) that publishes a family of libraries under the Maven group `io.micronaut.jsonschema`. It is a library/tooling repository, not a deployable service. It does four jobs in both directions between Java types and JSON Schema:

1. **Beans to schemas** at compile time (annotation processor).
2. **Schemas to beans** at build time (source generator, Gradle/Maven plugins).
3. **Validating data** against schemas at run time (validator modules).
4. **Validating Micronaut application configuration** against schemas on the classpath (configuration validator, with a CLI).

## Context view

```mermaid
flowchart LR
    dev["Application developer"]
    subgraph repo["micronaut-json-schema"]
        proc["Annotation processor and annotations"]
        gen["Schema-to-source generator and plugins"]
        val["Runtime JSON validators"]
        cfg["Configuration validator"]
    end
    mncore["Micronaut core / inject / json"]
    sourcegen["Micronaut SourceGen"]
    serde["Micronaut Serde"]
    oracle["Oracle database (JDBC)"]
    remote["Remote schema URLs"]
    nnt["NetworkNT json-schema-validator"]
    dev --> proc
    dev --> gen
    dev --> val
    dev --> cfg
    proc --> mncore
    gen --> sourcegen
    gen --> serde
    gen -->|"discovery"| oracle
    gen -->|"allow-listed refs"| remote
    val --> nnt
    cfg --> mncore
```

## Module view

```mermaid
flowchart TD
    annotations["json-schema-annotations"]
    common["json-schema-common"]
    processor["json-schema-processor"]
    utils["json-schema-utils"]
    validator["json-schema-validator"]
    nnt["json-schema-validator-networknt"]
    validation["json-schema-validation"]
    cfgval["json-schema-configuration-validator"]
    generator["json-schema-generator"]
    gradle["json-schema-gradle-plugin"]
    maven["json-schema-maven-plugin"]
    bom["json-schema-bom"]
    processor --> annotations
    processor --> common
    generator --> annotations
    generator --> common
    gradle --> generator
    maven --> generator
    utils --> annotations
    validator --> utils
    nnt --> validator
    validation --> validator
    validation --> nnt
    cfgval --> utils
```

| Module | Role | Detail page |
|---|---|---|
| `json-schema-annotations` | `@JsonSchema`, `@GeneratedFromJsonSchema`, `JsonSchemaNaming` | [Processor](components/processor.md) |
| `json-schema-common` | `Schema` model (`io.micronaut.jsonschema.model.Schema`) and `JsonSchemaMapperFactory`, shared by processor and generator | [Processor](components/processor.md) |
| `json-schema-processor` | `TypeElementVisitor` that writes `*.schema.json` at compile time | [Processor](components/processor.md) |
| `json-schema-generator` | JSON Schema to Java/Kotlin source; records pipeline with discovery providers | [Generator](components/generator.md) |
| `json-schema-gradle-plugin` / `json-schema-maven-plugin` | Build-tool front ends for the records pipeline | [Generator](components/generator.md) |
| `json-schema-utils` | Classpath schema resource loaders and `micronaut.jsonschema` config | [Validators](components/validators.md) |
| `json-schema-validator` | Built-in JSON Schema validation engine (`JsonSchemaValidator`) | [Validators](components/validators.md) |
| `json-schema-validator-networknt` | `JsonSchemaValidator` backed by NetworkNT | [Validators](components/validators.md) |
| `json-schema-validation` | Aggregator that depends on both validator modules (back-compat) | [Validators](components/validators.md) |
| `json-schema-configuration-validator` | Validates `Environment` against schemas; CLI, endpoint, health | [Configuration validator](components/configuration-validator.md) |
| `json-schema-bom` | Maven BOM for all modules | - |
| `test-suite*` | Integration tests, per language, and shared TCK (not published as libraries) | [Development](development.md) |

## Key design decisions

- **Schema generation is a compile-time visitor.** `JsonSchemaVisitor` (`json-schema-processor/src/main/java/io/micronaut/jsonschema/visitor/JsonSchemaVisitor.java:62`) is a `TypeElementVisitor<JsonSchema, Object>` with `VisitorKind.ISOLATING`, so it works for Java, Kotlin and Groovy via Micronaut's AST abstraction and is registered through `META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor`.
- **Common model split out.** `Schema` lives in `json-schema-common` so the processor (beans to schema) and the generator (schema to beans) share one model and one Jackson mapper factory.
- **Generated code reuses Micronaut SourceGen.** `SourceGenerator` builds `ClassDef`/`RecordDef`/`InterfaceDef`/`EnumDef` models and emits Java or Kotlin; generated types carry `@Serdeable` and `@JsonSchema`.
- **Pluggable validator.** `JsonSchemaValidator` is annotated `@DefaultImplementation(DefaultJsonSchemaValidator.class)`; the NetworkNT module replaces it. Since 2.3.2 the engine is built in and NetworkNT is optional; `json-schema-validation` keeps the old dependency set.
- **Opt-in generation from external sources.** The records pipeline is not bound to compilation by default (Maven `skip` defaults to true), because it may need a live database.
- **Binary compatibility tracking.** Modules use `micronautBuild.binaryCompatibility.enabledAfter(...)`; accepted breaks live in `config/accepted-api-changes.json`.
- **Build conventions** are in `buildSrc` (`io.micronaut.build.internal.json-schema-module`, `...-base`, `...test-suite-generator`).

## Directory layout

| Path | Contents |
|---|---|
| `json-schema-*/` | Published modules (sources under `src/main/java`) |
| `test-suite*/` | Test-only projects (Java, Groovy, Kotlin, Python, generator fixtures, validator TCK) |
| `buildSrc/` | Convention plugins, `BeanGeneratorTask`, `MockSchemaServerService` |
| `src/main/docs/guide/` | Asciidoc user guide (`toc.yml` defines order) |
| `config/` | Checkstyle, license header, accepted API changes |
| `.github/workflows/` | CI (synced from micronaut-project-template) |
| `.agents/`, `.clinerules/` | Contributor tooling instructions for AI agents |
