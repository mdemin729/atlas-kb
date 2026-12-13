---
title: Supporting modules — annotations, common, adoc, bom
summary: What openapi-annotations (Micronaut-specific source-retention annotations), openapi-common (forked Swagger Jackson mappers for OpenAPI 3.0/3.1), openapi-adoc and openapi-bom contain.
order: 40
sources:
  - openapi-annotations
  - openapi-common
  - openapi-annotations/build.gradle.kts
  - openapi-common/build.gradle.kts
  - openapi-adoc/build.gradle.kts
  - openapi-bom/build.gradle.kts
  - openapi-adoc/src/main/java/io/micronaut/openapi/adoc/OpenApiToAdocConverter.java
---

# Supporting modules

## openapi-annotations

Artifact `micronaut-openapi-annotations`, built with the `io.micronaut.build.internal.openapi-simple-module` convention plugin (see [buildSrc](openapi-generator.md#buildsrc-convention-plugins-and-tasks)). It has no logic of its own: every type is an annotation in `openapi-annotations/src/main/java/io/micronaut/openapi/annotation/`. The processor ([openapi-processor](openapi-processor.md)) reads them as annotation metadata while compiling.

### Retention and why it matters

All annotations except one use `@Retention(SOURCE)`: they exist only for the compiler and never reach the user's runtime classes. The exception is `OpenAPIRequest` (`RUNTIME`, `@Inherited`, targets `PARAMETER` / `ANNOTATION_TYPE`). It is a stand-in for Micronaut's `@RequestBean`, so that applications without `micronaut-http` (the source comment mentions Spring Boot) can mark a parameter as a wrapper of request details (`openapi-annotations/src/main/java/io/micronaut/openapi/annotation/OpenAPIRequest.java`).

### Annotation inventory

| Annotation | Targets | Purpose |
|---|---|---|
| `@OpenAPIInclude` (repeatable via `OpenAPIIncludes`) | type, annotation type | Adds controllers or management endpoints that you cannot annotate (already compiled classes). Members: `value`/`classes` (alias), `classNames`, `packages` (no wildcard: each package listed explicitly), `groups`, `groupsExcluded`, `uri`, `tags`, `security`, `description`, `extensions`. |
| `@OpenAPIExclude` (repeatable via `OpenAPIExcludes`) | type, annotation type | Removes controllers or endpoints from processing: `value`/`classes`, `classNames`, `packages` (no wildcard). Since 6.18.0. |
| `@OpenAPIExtraSchema` (repeatable via `OpenAPIExtraSchemas`) | package, type | Forces schemas into `components/schemas` even when nothing references them (by default unused schemas are dropped). Members: `value`/`classes`, `classNames`, `excludeClasses`, `excludeClassNames`, `packages`, `excludePackages`. Since 6.12.0. |
| `@OpenAPIGroup` (repeatable via `OpenAPIGroups`) | package, type, method | Puts an endpoint into named groups (`value`/`names`), excludes it from others (`exclude`), and attaches group-specific `extensions`. |
| `@OpenAPIGroupInfo` (repeatable via `OpenAPIGroupInfos`) | package, type, annotation type | Per-group `info` (an `@OpenAPIDefinition`) and `securitySchemes`, so each group's file gets its own description. |
| `@OpenAPIDecorator` | type, method | Adds a prefix (`value`/`opIdPrefix`) and suffix (`opIdSuffix`) to operation ids. `addAlways` (default `true`) controls whether an explicit `@Operation(operationId)` is decorated too. Designed for generic interfaces reused by several controllers. |
| `@OpenAPIManagement` | type, annotation type | Includes Micronaut management endpoints; `tags`, `security`, `groups`, `groupsExcluded`. |
| `@OpenAPISecurity` | type, annotation type | Includes Micronaut security endpoints; `tags`, `security`. |
| `@OpenAPIRequest` | parameter, annotation type | Runtime marker for request-wrapper parameters (see above). |

The plural `*s` types (`OpenAPIIncludes`, `OpenAPIExcludes`, `OpenAPIExtraSchemas`, `OpenAPIGroups`, `OpenAPIGroupInfos`) are only the `@Repeatable` containers.

Each class-valued member comes with a `String[]` twin (`classNames`, `excludeClassNames`) for types that are not on the annotation processor's classpath.

Usage examples for every annotation (in Java, Groovy, Kotlin and Python) are in [docs-examples](docs-examples.md): `Application` in `docs-examples/example-java/src/main/java/io/micronaut/configuration/openapi/docs/` uses `@OpenAPIExclude` and `@OpenAPIInclude`, `extraschema/Application.java` uses `@OpenAPIExtraSchema`.

### Dependencies

`openapi-annotations/build.gradle.kts` exposes `swagger-annotations` (`libs.managed.swagger.annotations`) and `micronaut-core`, `micronaut-inject`, `micronaut-http` as `api`, so applications get `@OpenAPIDefinition`, `@Operation` etc. transitively. Each Micronaut `api` dependency strips its `io.micronaut`, `org.slf4j` (and for inject also `jakarta.inject` / `jakarta.annotation`) transitives, and `micronaut-inject-java` and `micronaut-core-bom` are excluded from every configuration. Guide pages: `src/main/docs/guide/micronautOpenApiAnnotations/`.

## openapi-common

Artifact `micronaut-openapi-common`, with the `binary-compatibility-check` plugin plus the `openapi-simple-module` convention. It is the one place that knows how to read and write Swagger model objects (`io.swagger.v3.oas.models.*`) as JSON/YAML for both OpenAPI 3.0 and 3.1. Nearly every class carries the comment "copied from swagger-core library": the module is a fork of swagger-core's Jackson support, adapted to the Jackson 3 package namespace (`tools.jackson.*`, with annotations still from `com.fasterxml.jackson.annotation`).

`openapi-common/build.gradle.kts` declares `api` dependencies on Jackson databind, the Jackson YAML dataformat and `swagger-models`, and excludes the Micronaut inject artifacts.

### Entry points

```mermaid
flowchart TD
    utils["OpenApiUtils (static mappers)"]
    factory["ObjectMapperFactory"]
    ser30["MODULE_SERIALIZATION_30 and 31 (serializer modifiers)"]
    deser["DeserializationModule / DeserializationModule31"]
    mixins["mixins: ExtensionsMixin, SchemaMixin, Schema31Mixin ..."]
    models["swagger-models classes"]
    utils -->|"builds at class init"| factory
    factory --> ser30
    factory --> deser
    factory -->|"addMixIns"| mixins
    mixins -.->|"annotate without touching"| models
```

- `OpenApiUtils` (`openapi-common/src/main/java/io/micronaut/openapi/OpenApiUtils.java`) holds six public static mappers, built once at class initialization: `JSON_MAPPER`, `JSON_MAPPER_31`, `YAML_MAPPER`, `YAML_MAPPER_31`, `CONVERT_JSON_MAPPER`, `CONVERT_JSON_MAPPER_31`, with getters (`getJsonMapper()`, `getYamlMapper31()`, ...). Also the constant `OPENAPI_31_VERSION = "3.1.0"`. The JSON mappers additionally enable `ACCEPT_SINGLE_VALUE_AS_ARRAY` and `INCLUDE_SOURCE_IN_LOCATION`.
- `ObjectMapperFactory` (`openapi-common/src/main/java/io/micronaut/openapi/swagger/core/util/ObjectMapperFactory.java`) builds them: `createJson()`, `createJson31()`, `createYaml()`, `createYaml31()`, `createConvertObjectMapper()`, `createConvertObjectMapper31()`.

The 3.0 and 3.1 variants differ in three ways, all selected by a single `openapi31` flag in `ObjectMapperFactory.create`:

| Aspect | 3.0 mappers | 3.1 mappers |
|---|---|---|
| Serialization module | `MODULE_SERIALIZATION_30` wraps `Schema` with `SchemaSerializer` | `MODULE_SERIALIZATION_31` wraps `Schema` with `Schema31Serializer` |
| Deserialization module | `DeserializationModule` | `DeserializationModule31` (also wraps `OpenAPI` in `OpenAPI31Deserializer`, which sets `SpecVersion.V31` after normal deserialization) |
| Mixins for `Schema`, `Components`, `OpenAPI`, `Discriminator`, `Info` | `SchemaMixin`, `ComponentsMixin`, `OpenAPIMixin`, `DiscriminatorMixin`, `InfoMixin` (+ `LicenseMixin`) | `Schema31Mixin`, `Components31Mixin`, `OpenAPI31Mixin`, `Discriminator31Mixin`; `Info` uses plain `ExtensionsMixin` |

Common to every mapper: `NON_NULL` inclusion for values and content, properties not sorted alphabetically (insertion order is preserved in the output), `USE_GETTERS_AS_SETTERS`, `WRITE_BIGDECIMAL_AS_PLAIN`, and an accessor naming strategy that accepts a first character of any case. The YAML factory disables the `---` document start marker, enables `MINIMIZE_QUOTES`, `SPLIT_LINES` and `ALWAYS_QUOTE_NUMBERS_AS_STRINGS`, and rejects duplicate keys when loading. The "convert" mappers are JSON-only, also enable `ALLOW_FINAL_FIELDS_AS_MUTATORS` and `DEFAULT_VIEW_INCLUSION`, disable `FAIL_ON_NULL_FOR_PRIMITIVES`, and apply no mixins; they exist for `convertValue` between model types.

### Mixins

`jackson/mixin/` holds annotation-only abstract classes registered through `addMixIns`, so the Swagger model classes need no changes.

- `ExtensionsMixin` (`@JsonAnyGetter getExtensions()` and `@JsonAnySetter addExtension`) is applied to about two dozen model types (`Contact`, `Server`, `Tag`, `Parameter`, `ApiResponse`, `SecurityScheme`, ...) so that `x-*` vendor extensions are written inline and read back.
- `SchemaMixin` (3.0) hides every JSON Schema 2020-12 property that 3.0 does not have (`$id`, `$anchor`, `$schema`, `types`, `patternProperties`, `prefixItems`, `if`/`then`/`else`, `const`, `examples`, ...) with `@JsonIgnore`, so a model built with 3.1 features still serializes as valid 3.0.
- `Schema31Mixin` does the reverse: hides the 3.0-only `nullable`, boolean `exclusiveMinimum/Maximum` and `type`, publishes `types` as `type`, and its nested `TypeSerializer` writes a one-element set as a plain string and a larger set as an array. Property order starts with `type`, `format`, `if`, `then`, `else`.
- `OpenAPIMixin` routes `paths` through `PathsSerializer` and ignores `webhooks` (3.0 has none); the 3.1 counterpart is `OpenAPI31Mixin`.

### Serializers (`jackson/`)

| Class | Behaviour |
|---|---|
| `SchemaSerializer` | If a schema has a non-blank `$ref`, writes only `{"$ref": ...}` and drops all sibling properties (3.0 semantics). Otherwise delegates; when the example was explicitly set to `null` (`getExampleSetFlag()` true and value null) it appends an explicit `example: null`. |
| `Schema31Serializer` | Writes a boolean schema (`getBooleanSchemaValue()`) as a bare `true`/`false`; keeps `$ref` siblings (allowed in 3.1); same explicit-null `example` handling. |
| `MediaTypeSerializer`, `ExampleSerializer` | Same "explicit null" trick for `MediaType.example` and `Example.value`; used in both 3.0 and 3.1 modules. |
| `PathsSerializer` | Writes path entries followed by `x-` extensions when extensions are present. |
| `CallbackSerializer`, `ApiResponsesSerializer`, `AdditionalPropertiesDeserializer` | Companions in the same package (not opened in detail). |

All delegating serializers wrap the Jackson default serializer produced by a `ValueSerializerModifier`, which is why they take it in the constructor and forward `resolve`.

### Deserializers (`util/`)

`DeserializationModule` and `DeserializationModule31` register the same set of deserializers, 3.1 versions being subclasses that set `openapi31 = true`: `Model[31]Deserializer` (schemas), `Parameter[31]Deserializer`, `SecurityScheme[31]Deserializer`, `ApiResponses[31]Deserializer`, `Paths[31]Deserializer`, `Callback[31]Deserializer`, and enum deserializers for `Header.StyleEnum`, `Encoding.StyleEnum`, `EncodingProperty.StyleEnum`.

Non-obvious behaviour:

- `ModelDeserializer` reads the node as a tree and picks the concrete `Schema` subclass: a boolean node becomes a boolean schema; `allOf`/`anyOf`/`oneOf` gives `ComposedSchema`; `type` plus `format` selects `IntegerSchema`, `NumberSchema`, `BooleanSchema`, `StringSchema`, `DateSchema` (`date`), `DateTimeSchema` (`date-time`), `EmailSchema`, `PasswordSchema`, `UUIDSchema`; `object` with `additionalProperties` becomes `MapSchema` (or `ObjectSchema` when `additionalProperties: false`); `$ref` becomes a ref-only `Schema`. Untyped schemas become `ObjectSchema` unless the Swagger `Schema.USE_ARBITRARY_SCHEMA_PROPERTY` flag (read from environment or system property in a static initializer) is true. For object-like schemas it also stores the raw node into `jsonSchema` via the 3.1 mapper.
- With `openapi31 = true` it always produces `JsonSchema`, moving `type` (string or array) into the `types` set and handling `additionalProperties` recursively.
- `ApiResponsesDeserializer` treats child names starting with `x-` as extensions and everything else as status-code keys. `ParameterDeserializer` dispatches on `in` (`query`, `header`, `path`, `cookie`) to the matching `*Parameter` subclass, and a `$ref` parameter keeps its `description` only in 3.1.
- `PrimitiveType` (enum, copied from swagger-core) maps Java classes to Swagger primitive schemas with both `createProperty()` (3.0 types such as `StringSchema`) and `createProperty31()` (`JsonSchema` with `typesItem`). For `byte`/`binary` it honours `Schema.BINARY_STRING_CONVERSION_PROPERTY` (system property or environment) to emit a `StringSchema` with a format instead of `ByteArraySchema`/`BinarySchema`.

### Consumers

Used by the processor (`Utils.getYamlMapper()` / `getJsonMapper()` wrap these mappers), by the `openapi-adoc` converter, and by the tests of [docs-examples](docs-examples.md), whose `OpenApiSpec` helpers parse the generated `META-INF/swagger/*.yml` back into an `OpenAPI` object with `OpenApiUtils.getYamlMapper()`.

## openapi-adoc

Artifact `micronaut-openapi-adoc`. `OpenApiToAdocConverter.convert()` reads an OpenAPI file from the system property `OpenApiToAdocConfigProperty.MICRONAUT_OPENAPI_ADOC_OPENAPI_PATH`, renders FreeMarker templates (`TemplatePaths`: overview, paths, parameters, responses, definitions, ...) and writes to `build/generated/openApiDoc.adoc` by default (output dir and file name configurable by system properties; appends if the file exists). `md/MdToAdocConverter` (pegdown/parboiled) converts Markdown descriptions. The processor uses it through `AdocModule` (compileOnly dependency). User docs: `src/main/docs/guide/convertToAdoc.adoc`.

## openapi-bom

Artifact `micronaut-openapi-bom` (plugin `io.micronaut.build.internal.bom`) aligning versions of all published modules; suppressions for accepted version regressions are in `openapi-bom/build.gradle.kts`.
