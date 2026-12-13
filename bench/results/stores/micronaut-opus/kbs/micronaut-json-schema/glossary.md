---
title: Glossary
summary: Project-specific terms - outputLocation, base URI, records profile, discovery provider, retrieval mode, TCK, configuration schemas, suppressions and more.
order: 100
sources:
  - json-schema-annotations/src/main/java/io/micronaut/jsonschema/naming/JsonSchemaNaming.java
  - json-schema-generator/src/main/java/io/micronaut/jsonschema/generator/records/JsonSchemaRecordsPipeline.java
  - json-schema-configuration-validator/src/main/java/io/micronaut/jsonschema/configuration/validator/ConfigurationValidatorConfiguration.java
---

# Glossary

| Term | Meaning |
|---|---|
| **`@JsonSchema`** | Annotation that triggers schema generation for a class (or marks a property as a reference). See [Processor](components/processor.md). |
| **outputLocation** | Folder under `META-INF/` where generated schemas live; default `schemas`. Processor option `micronaut.jsonschema.outputLocation`, runtime property `micronaut.jsonschema.output-location`. They must match. |
| **Base URI** | Prefix of a generated schema's `$id`. Default `classpath:META-INF/<outputLocation>` since 2.3.2; the validator's `base-uri` (default `http://localhost:8080/schemas/`) maps a served URL back to the classpath. |
| **`.schema.json`** | Suffix of generated schema files (`JsonSchemaNaming.SUFFIX`). |
| **Configuration schemas** | JSON schemas for `@ConfigurationProperties` shipped by Micronaut modules under `META-INF/micronaut-configuration-schemas/<FQCN>.json`, with an `x-micronaut.prefix`. Input to the configuration validator. |
| **Built-in engine** | `JsonSchemaEngine` in `json-schema-validator`, this repo's own JSON Schema implementation (drafts 04 to 2020-12). |
| **NetworkNT** | Third-party `com.networknt:json-schema-validator`, used only by `micronaut-json-schema-validator-networknt` / `micronaut-json-schema-validation`. |
| **TCK** | `test-suite-validator-tck`: shared tests every `JsonSchemaValidator` implementation must pass. |
| **jsonSchemaRecords** | Name of the Gradle extension, Maven property prefix and log prefix (`[jsonschema-records]`) of the discovery-and-generation pipeline. |
| **Source / SourceSpec** | One configured discovery input: `name`, `provider` id, `options` (e.g. `owner`, `include`, `exclude`). |
| **Discovery provider** | Implementation of `SchemaDiscoveryProvider` selected by `providerId()`; built-ins `oracle-domains`, `oracle-duality-views`. |
| **Retrieval mode** | How a provider obtained a schema: `DOMAIN_DDL`, `DOMAIN_CONSTRAINTS`, `DUALITY_DB_PROVIDED`. Recorded in the manifest. |
| **SQL domain / JSON duality view** | Oracle database objects that can carry a JSON Schema (domain `VALIDATE USING '...'`, duality view `JSON_SCHEMA` column). |
| **Schema cache dir** | Where discovered schemas and `manifest.json` are written (`build/jsonschema-cache` or `target/jsonschema-cache`). |
| **Records profile** | Stricter `SourceGenerator` mode enabled by the pipeline (`GeneratorContext.enableJsonSchemaRecordsProfile`). |
| **skipOnError / failOnMissingSource** | Pipeline switches: skip individual failing schemas with a warning; fail the build if a source yields nothing or is unreachable. |
| **`@GeneratedFromJsonSchema`** | Class-retention marker on generated types so coverage tools ignore them. |
| **Suppressions** | Property patterns (with `*`) for the configuration validator: built-in ones are silently dropped, user ones downgrade errors to warnings. |
| **fail-on-not-present** | Treat configuration keys absent from the schema as errors (default true). |
| **DI validation strategy** | `REACHABLE`, `APPLICATION_BEANS`, `ALL_BEANS` — which bean definitions the dependency-injection check covers. |
| **`configurationerrors` / `injecterrors`** | Management endpoint ids (and health indicator names `configuration`, `injecterrors`) exposed by the configuration validator. |
