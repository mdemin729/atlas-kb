---
title: Annotation processor (schema from beans)
summary: How json-schema-processor turns @JsonSchema classes into META-INF/schemas/*.schema.json at compile time - options, type mapping, aggregators, $id naming.
order: 30
sources:
  - json-schema-processor/src/main/java/io/micronaut/jsonschema/visitor/JsonSchemaVisitor.java
  - json-schema-processor/src/main/java/io/micronaut/jsonschema/visitor/context/JsonSchemaContext.java
  - json-schema-processor/src/main/java/io/micronaut/jsonschema/visitor/aggregator
  - json-schema-annotations/src/main/java/io/micronaut/jsonschema/JsonSchema.java
  - json-schema-annotations/src/main/java/io/micronaut/jsonschema/naming/JsonSchemaNaming.java
  - json-schema-common/src/main/java/io/micronaut/jsonschema/model/Schema.java
  - src/main/docs/guide/processor/sources/validationAnnotations.adoc
---

# Annotation processor (schema from beans)

Modules: `json-schema-annotations`, `json-schema-common`, `json-schema-processor`.

## Responsibility

At compile time, for every class annotated with `@io.micronaut.jsonschema.JsonSchema`, write a JSON Schema (draft 2020-12) that mirrors how the bean would be serialised. The output is a classpath resource the runtime [validator](validator.md) can load later.

## Public surface

| Element | Where | Notes |
|---|---|---|
| `@JsonSchema(title, description, uri)` | `json-schema-annotations/.../JsonSchema.java` | `RUNTIME` retention, on types or fields. Defaults: title = simple class name, description = Javadoc, uri derived from title. |
| `@GeneratedFromJsonSchema` | `json-schema-annotations/.../GeneratedFromJsonSchema.java` | `CLASS` retention marker put on *generated* beans (see [Generator](generator.md)) so JaCoCo skips them, without stopping Micronaut processors as `@Generated` would. |
| `JsonSchemaNaming` | `json-schema-annotations/.../naming/JsonSchemaNaming.java` | `@Internal` but shared: title, kebab-case URI, `$id`, file name. |
| `Schema` model | `json-schema-common/.../model/Schema.java` | Jackson-serialisable JSON Schema object used by both processor and generator. |
| `JsonSchemaMapperFactory` | `json-schema-common/.../serialization/JsonSchemaMapperFactory.java` | Creates the `tools.jackson.databind.ObjectMapper` (Jackson 3) used to write/read schemas. |
| `JsonSchemaVisitor` | `json-schema-processor/.../visitor/JsonSchemaVisitor.java` | `@Internal`; registered in `META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor`. |

## Processor options

Defined in `JsonSchemaContext` (`json-schema-processor/.../context/JsonSchemaContext.java:59-69`). Pass them as `-A` compiler arguments (the Python test suite uses `-Amicronaut.jsonschema.baseUri=https://example.com/schemas`, `test-suite-python/build.gradle`).

| Option | Default | Effect |
|---|---|---|
| `micronaut.jsonschema.outputLocation` | `schemas` | Folder under `META-INF/` for generated files |
| `micronaut.jsonschema.baseUri` | `classpath:META-INF/<outputLocation>` | Prefix of `$id` / `$ref` |
| `micronaut.jsonschema.binaryAsArray` | `false` | Parsed into the context but not read anywhere in `json-schema-processor/src/main`; `setSchemaType` always maps `byte[]` to a Base64 `string` |
| `micronaut.jsonschema.draft` | `DRAFT_2020_12` | Only one draft exists. Note `createDefault` calls `JsonSchemaDraft.valueOf(JSON_SCHEMA_DRAFT_PARAMETER)` with the option *name*, not its value (`JsonSchemaContext.java:80-81`), so setting this option is likely to fail. |
| `micronaut.jsonschema.strictMode` | `false` | Adds `additionalProperties: false` to bean schemas |

## How a schema is built

```mermaid
flowchart TD
  visit["visitClass(element)"] --> ctx["get/create JsonSchemaContext<br/>(shared per compilation)"]
  ctx --> top["createTopLevelSchema"]
  top --> ids["title, $id, $schema<br/>via JsonSchemaNaming"]
  top --> type["setSchemaType"]
  type -->|"bean"| props["setBeanSchemaProperties<br/>for each bean property: createSchema"]
  props -->|"property type has @JsonSchema"| ref["Schema.reference($id)"]
  props -->|"otherwise"| top
  top --> agg["aggregators:<br/>Jackson, Validation, Documentation"]
  agg --> write["writeSchema to<br/>META-INF/outputLocation/name.schema.json"]
```

- **Type mapping** (`setSchemaType`, `JsonSchemaVisitor.java:178`): `byte[]` to `string`; `Map<K,V>` to `object` with `additionalProperties`; `Collection<E>` to `array` (`uniqueItems` for `Set`); enums to `string` + `enum` (honouring `@JsonProperty` on constants); integral numbers to `integer`, others to `number`; `CharSequence` to `string`; `Temporal` to `string` with `time`/`date`/`date-time`; `TemporalAmount` to `duration`; `UUID` to `uuid`; anything else is treated as a bean (`object` + properties).
- **References**: a property whose type (or the property itself) carries `@JsonSchema` becomes a `$ref` to that type's `$id` rather than an inlined schema. Schemas are cached by type name in `createdSchemasByType`, which also breaks recursion.
- **Aggregators** (`visitor/aggregator/`): `JacksonInfoAggregator` (property naming, subtypes, etc.), `ValidationInfoAggregator` (jakarta.validation constraints such as `@Size`, `@Pattern`, `@Min` — `@Future`/`@Past` are unsupported, see `src/main/docs/guide/processor/sources/validationAnnotations.adoc`), `DocumentationInfoAggregator` (Javadoc to `description`).
- **Isolating visitor** (`getVisitorKind() == ISOLATING`) so incremental compilation works; each file is written with its originating elements.
- A warning is emitted when a schema has neither an absolute `uri` nor a base URI.

## Naming rules

`JsonSchemaNaming.uri(title, uri)` returns `/<camelCaseToKebabCase(title)>.schema.json` (nested-type dots are dropped), or `<uri>.schema.json` for a relative `uri`, or the `uri` itself if absolute (contains `://`). `id()` prefixes the base URI. `fileName()` strips the base URI or, for absolute URIs, the URL path minus `outputLocation`. Example: `class SalesItem` with defaults becomes `$id = classpath:META-INF/schemas/sales-item.schema.json`, file `META-INF/schemas/sales-item.schema.json`.

## Serving the schemas

The repo provides no HTTP controller. The guide (`src/main/docs/guide/processor/serving.adoc`) recommends Micronaut static resources mapping `/schemas/**` to `classpath:META-INF/schemas`, and setting both the processor `baseUri` and `micronaut.jsonschema.validation.base-uri` to the public URL.
