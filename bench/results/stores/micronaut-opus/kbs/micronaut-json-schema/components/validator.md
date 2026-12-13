---
title: Schema loading and validation runtime
summary: JsonSchemaValidator API, the built-in engine vs the NetworkNT replacement, classpath schema loaders, $ref resolution rules, caching and the micronaut.jsonschema.validation.* properties.
order: 40
sources:
  - json-schema-utils/src/main/java/io/micronaut/jsonschema/utils
  - json-schema-validator/src/main/java/io/micronaut/jsonschema/validation/JsonSchemaValidator.java
  - json-schema-validator/src/main/java/io/micronaut/jsonschema/validation/DefaultJsonSchemaValidator.java
  - json-schema-validator/src/main/java/io/micronaut/jsonschema/validation/JsonSchemaValidatorConfiguration.java
  - json-schema-validator/src/main/java/io/micronaut/jsonschema/validation/engine/JsonSchemaEngine.java
  - json-schema-validator-networknt/src/main/java/io/micronaut/jsonschema/validation/networknt
  - json-schema-validation/build.gradle.kts
---

# Schema loading and validation runtime

Modules: `json-schema-utils`, `json-schema-validator`, `json-schema-validator-networknt`, `json-schema-validation` (aggregate).

## Which artifact to depend on

| Artifact | Validator bean in effect | Pulls NetworkNT? |
|---|---|---|
| `micronaut-json-schema-validator` | `DefaultJsonSchemaValidator` (built-in engine) | no |
| `micronaut-json-schema-validator-networknt` | `NetworkNtJsonSchemaValidator` (`@Replaces(JsonSchemaValidator.class)`) | yes (`com.networknt:json-schema-validator` 3.x) |
| `micronaut-json-schema-validation` | NetworkNT, because it depends on both (`json-schema-validation/build.gradle.kts`) — keeps pre-2.3.2 behaviour | yes |

The split happened in 2.3.2 (`binaryCompatibility.enabledAfter("2.3.2")` in all three build files).

## Public API

`io.micronaut.jsonschema.validation.JsonSchemaValidator` (`@DefaultImplementation(DefaultJsonSchemaValidator.class)`):

| Method | Schema source |
|---|---|
| `validate(String json, Class<T> type)` | schema generated for `type` |
| `validate(Object value, Class<T> type)` | schema generated for `type` |
| `validate(Object value, Map<String,Object> jsonSchema)` | ad-hoc schema as map |
| `validate(Object value, String jsonSchema)` | ad-hoc schema as JSON text |

All return a mutable, ordered `Set<? extends ValidationMessage>` (empty = valid). Values may be any object the app's `JsonMapper` can serialise, a `JsonNode`, or a `String` parsed as JSON. `IllegalArgumentException` signals a missing generated schema, an invalid schema, or an unresolvable `$ref`; `IOException` signals I/O failures.

`io.micronaut.jsonschema.utils.JsonSchemaClassPathResourceLoader` (since 1.7.0):
- `jsonSchemaStringForClass(Class)` — schema text for a class;
- `jsonSchemas()` — all schemas keyed by relative path (since 2.0.0);
- `createDefault(ClassLoader)` — DI-free composite for CLI use (since 2.2.0).

## Classpath schema loaders

```mermaid
flowchart LR
  comp["CompositeJsonSchemaClassPathResourceLoader"]
  cfgL["ConfigurationJsonSchemaClassPathResourceLoader<br/>META-INF/micronaut-configuration-schemas/FQCN.json"]
  genL["DefaultJsonSchemaClassPathResourceLoader<br/>META-INF/outputLocation/kebab-name.schema.json"]
  comp --> cfgL
  comp --> genL
```

- `ConfigurationJsonSchemaClassPathResourceLoader` reads schemas that Micronaut core (5.0.0-M10+) ships for `@ConfigurationProperties` under `META-INF/micronaut-configuration-schemas/`, named `<fully.qualified.Class>.json`.
- `DefaultJsonSchemaClassPathResourceLoader` finds processor output using `JsonSchemaNaming` and `JsonSchemaConfiguration.getOutputLocation()`.
- `jsonSchemas()` scans every classpath root for the folder (`JsonSchemaResourceUtils.resolveSchemas`), skipping hidden files, and returns lazy `Readable`s; first match wins.
- `micronaut.jsonschema.output-location` (`JsonSchemaConfigurationProperties`, default `schemas`) must match the processor's `outputLocation` option.

## Built-in validator (`DefaultJsonSchemaValidator`)

- Builds one `JsonSchemaEngine` with default dialect 2020-12 and the configured base URI turned into a "directory" URI (trailing `/`).
- **Caches**: per `Class` in a `ConcurrentHashMap`; ad-hoc schemas (keyed by string or by `JsonNode`) in an LRU `ConcurrentLinkedHashMap` of 256 entries. A compile that hit an I/O error is not cached.
- Non-finite doubles (`NaN`, `Infinity`) are validated as strings, matching how mappers write them (`nonFiniteAsStrings`).
- `assert-formats` (default `true`) makes `format` an assertion.

### `$ref` resolution (`ClasspathSchemaRetriever`)

1. `https://json-schema.org/...` / `http://json-schema.org/...` meta-schemas come from bundled resources `META-INF/micronaut-json-schema-validation/metaschemas/` — never the network (`JsonSchemaEngine.bundledMetaSchema`).
2. `classpath:META-INF/<outputLocation>/...` is read from the generated schemas folder.
3. Other `classpath:` URIs are refused unless their folder is listed in `micronaut.jsonschema.validation.classpath-folders` (and contain no `../`).
4. URIs starting with `micronaut.jsonschema.validation.base-uri` are mapped onto the generated schemas folder; path traversal outside the folder throws (`JsonSchemaResourceUtils.resolvePathWithinFolder`).
5. Anything else: not resolved, and the compile fails as an unresolvable reference.

### Engine internals (`validation/engine/`)

`JsonSchemaEngine` supports draft-04, -06, -07, 2019-09 and 2020-12 (`Dialect`), compiles a schema once into an immutable graph (`SchemaCompiler`, `CompiledJsonSchema`) under a lock, then evaluates concurrently. Keyword families live in `ApplicatorKeywords`, `ValidationKeywords`, `ReferenceKeywords`, `Vocabularies`, `Formats` (with `EcmaRegex`, `Idna`). `validate` first runs a fast fail-at-first-error pass (`isValid`) and only collects messages when invalid. A `StackOverflowError` on deeply nested input becomes `IllegalStateException`. The engine is verified against `test-suite-validator-tck` (which embeds the official JSON-Schema-Test-Suite).

## NetworkNT validator

`NetworkNtJsonSchemaValidator` builds a `SchemaRegistry` for draft 2020-12 with a classpath resource loader and the `SchemaRegistryConfig` bean from `JsonSchemaValidationFactory` (JSON-pointer paths, format assertions on). Replace that bean to customise NetworkNT. It ignores `classpath-folders` and can load any classpath resource (`JsonSchemaValidatorConfiguration` Javadoc).

## Configuration

| Property | Default | Used by |
|---|---|---|
| `micronaut.jsonschema.output-location` | `schemas` | loaders, both validators |
| `micronaut.jsonschema.validation.base-uri` | `http://localhost:8080/schemas/` | both validators |
| `micronaut.jsonschema.validation.classpath-folder` | `META-INF/schemas/` | deprecated, not used |
| `micronaut.jsonschema.validation.classpath-folders` | none | built-in only |
| `micronaut.jsonschema.validation.assert-formats` | `true` | built-in only |
