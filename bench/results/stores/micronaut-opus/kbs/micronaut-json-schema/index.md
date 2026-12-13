---
title: micronaut-json-schema
summary: Micronaut library that generates JSON Schemas from @JsonSchema beans at compile time, validates values against them, generates beans from schemas, and validates app configuration.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - src/main/docs/guide/toc.yml
---

# micronaut-json-schema

`micronaut-json-schema` is the Micronaut framework's JSON Schema module, published to Maven Central under group `io.micronaut.jsonschema` (version 2.4.0 at this commit). It is a multi-module Java library, not a service. Its original purpose (README: "Adds the generation of JSON Schema from Java classes") is an annotation processor that writes a draft 2020-12 JSON Schema for every `@JsonSchema` class into `META-INF/schemas/` at compile time, plus a runtime `JsonSchemaValidator` that loads those schemas from the classpath and validates objects, JSON text or ad-hoc schemas.

The repository has since grown three more capabilities. A **source generator** goes the other way and turns JSON Schema files, URLs or folders into Java/Kotlin `@Serdeable` classes and records using micronaut-sourcegen. An opt-in **records pipeline**, exposed as the Gradle plugin `io.micronaut.jsonschema.records` and the Maven goal `generate-from-json-schema-sources`, discovers schemas in Oracle SQL domains and JSON relational duality views over JDBC and generates records from them. A **configuration validator** checks a Micronaut application's configuration against the JSON schemas Micronaut ships for `@ConfigurationProperties` and can also check dependency-injection wiring. Results are available through a `ConfigurationErrors` bean, the `configurationerrors`/`injecterrors` management endpoints, health indicators, and a CLI that writes JSON/HTML reports for CI.

Main technologies: Java, Micronaut 5 (inject, AST visitors, management, serde), Jackson 3 (`tools.jackson`), micronaut-sourcegen, an in-house JSON Schema engine with optional NetworkNT `json-schema-validator`, the Gradle and Maven plugin APIs, JDBC/Oracle, and Gradle with the Micronaut build plugins. Test suites cover Java, Groovy, Kotlin and Python.

## Context

```mermaid
flowchart LR
  dev["Developer / build"]
  subgraph repo["micronaut-json-schema"]
    proc["processor"]
    val["validator (+ networknt)"]
    gen["generator + Gradle/Maven plugins"]
    cfg["configuration-validator"]
  end
  app["Micronaut application"]
  mn["Micronaut core<br/>configuration schemas"]
  ora["Oracle Database"]
  ci["CI"]
  dev -->|"compile @JsonSchema beans"| proc
  proc -->|"META-INF/schemas"| app
  app -->|"validate values"| val
  dev -->|"generate beans"| gen
  gen -->|"JDBC discovery"| ora
  cfg -->|"reads"| mn
  app -->|"Environment"| cfg
  ci -->|"CLI"| cfg
```

## Pages

- [Architecture](architecture.md): C4-style view of micronaut-json-schema, covering its Gradle modules, how they depend on each other, the build-time vs run-time split, and key design decisions.
- [Interfaces](interfaces.md): everything that crosses the repo boundary. Published `io.micronaut.jsonschema` Maven artifacts, management endpoints, the CLI, Gradle/Maven plugin entry points, SPIs, consumed libraries, Oracle views and config keys.
- [Annotation processor (schema from beans)](components/processor.md): how json-schema-processor turns `@JsonSchema` classes into `META-INF/schemas/*.schema.json` at compile time. Covers options, type mapping, aggregators and `$id` naming.
- [Schema loading and validation runtime](components/validator.md): the `JsonSchemaValidator` API, the built-in engine vs the NetworkNT replacement, classpath schema loaders, `$ref` resolution rules, caching and the `micronaut.jsonschema.validation.*` properties.
- [Source generator (beans from schema)](components/generator.md): how `SourceGenerator` turns JSON Schema files, URLs or folders into Java/Kotlin `@Serdeable` classes, records, interfaces and enums via micronaut-sourcegen.
- [Records pipeline, Oracle discovery and build plugins](components/records-pipeline.md): the opt-in jsonSchemaRecords pipeline. Covers the `SchemaDiscoveryProvider` SPI, the Oracle domain and duality-view providers, `manifest.json`, and the Gradle plugin and Maven goal that run it.
- [Configuration validator](components/configuration-validator.md): validates a Micronaut Environment against `@ConfigurationProperties` schemas. Also covers DI wiring checks, the `ConfigurationErrors` bean, the endpoints and health indicators, and the CLI.
- [Runtime flows](flows.md): sequence diagrams for compile-time schema generation, validating a value against a type's schema, record generation from Oracle, and configuration validation via the CLI.
- [Development, testing and release](development.md): building and testing with Gradle. Covers convention plugins, test suites per language, the validator TCK, Oracle test resources, CI workflows and the release process.
- [Glossary](glossary.md): project-specific terms such as outputLocation, base URI, records profile, discovery provider, retrieval mode, TCK, configuration schemas and suppressions.
