---
title: Annotation processor and annotations
summary: How @JsonSchema-annotated beans become META-INF schema files at compile time, the processor options, and the shared Schema model.
order: 20
sources:
  - json-schema-annotations/src/main/java/io/micronaut/jsonschema/JsonSchema.java
  - json-schema-processor/src/main/java/io/micronaut/jsonschema/visitor/JsonSchemaVisitor.java
  - json-schema-common/src/main/java/io/micronaut/jsonschema/model/Schema.java
  - src/main/docs/guide/processor/globalConfiguration.adoc
  - src/main/docs/guide/processor/serving.adoc
---

# Annotation processor and annotations

Modules: `json-schema-annotations`, `json-schema-common`, `json-schema-processor`.

## Public surface

| Element | Where | Notes |
|---|---|---|
| `@JsonSchema(title, description, uri)` | `json-schema-annotations/.../JsonSchema.java` | Runtime retention; targets `TYPE` and `FIELD`. Title defaults to class name, description to javadoc, URI to class name plus base URI. |
| `@GeneratedFromJsonSchema` | `json-schema-annotations/.../GeneratedFromJsonSchema.java` | Marker emitted on generated types when `generatedAnnotation` is on; lets JaCoCo skip them without stopping bean introspection. |
| `JsonSchemaNaming` | `.../naming/JsonSchemaNaming.java` | Computes titles, URIs and `$id` (`title`, `uri`, `isAbsolute`, `id`). |
| `Schema`, `JsonSchemaMapperFactory` | `json-schema-common` | JSON Schema document model and Jackson mapper (`tools.jackson` 3.x `ObjectMapper`). |

## How a schema is produced

`JsonSchemaVisitor.visitClass` (`JsonSchemaVisitor.java:82`) runs for each class carrying `@JsonSchema`:

1. Obtain or create a `JsonSchemaContext` stored in the `VisitorContext` (built from processor options).
2. `createTopLevelSchema` sets title, description, `$id` and `$schema` (draft URL), then `setSchemaType` maps Java types: `byte[]` to a Base64 string, `Map` to object with `additionalProperties`, `Collection` to array (`uniqueItems` for `Set`), enums to string with enum values, numbers, and so on.
3. Three `SchemaInfoAggregator`s enrich it in order: `JacksonInfoAggregator` (names, ignore, subtypes), `ValidationInfoAggregator` (jakarta validation constraints), `DocumentationInfoAggregator` (javadoc).
4. Properties whose type is itself `@JsonSchema` become `$ref` references (`Schema.reference`), not inlined copies. Created schemas are memoised in `context.createdSchemasByType()`.
5. `writeSchema` writes the file via `GeneratedFile` into `META-INF/<outputLocation>/` (default `schemas`, e.g. `META-INF/schemas/llama.schema.json`).

A warning is logged if a schema has a relative URI and no base URL is configured.

## Processor options

Declared via `getSupportedOptions()` and documented in `src/main/docs/guide/processor/globalConfiguration.adoc`.

| Option | Effect |
|---|---|
| `micronaut.jsonschema.baseUri` | Prepended to relative schema URLs; default `classpath:META-INF/<outputLocation>` |
| `micronaut.jsonschema.outputLocation` | Directory under `META-INF/` |
| `micronaut.jsonschema.binaryAsArray` | Encode `byte[]` as array instead of Base64 |
| `micronaut.jsonschema.draft` | Only `DRAFT_2020_12` supported |
| `micronaut.jsonschema.strictMode` | Unresolved properties error; non-nullable properties required |

## Serving schemas

Schemas are ordinary classpath resources. To expose them over HTTP, configure Micronaut static resources (`micronaut.router.static-resources.jsonschema.paths: classpath:META-INF/schemas`, `mapping: /schemas/**`) and set `baseUri` to the public URL, plus `micronaut.jsonschema.validation.baseUri` for the runtime validator so references still resolve from the classpath. See [Validators](validators.md).
