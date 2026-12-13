---
title: Runtime validators and schema loading
summary: JsonSchemaValidator API, the built-in engine versus the NetworkNT implementation, the validation aggregator module, and classpath schema loaders in json-schema-utils.
order: 40
sources:
  - json-schema-validator/src/main/java/io/micronaut/jsonschema/validation/JsonSchemaValidator.java
  - json-schema-validator/build.gradle.kts
  - json-schema-validator-networknt/build.gradle.kts
  - json-schema-validation/build.gradle.kts
  - json-schema-utils/src/main/java/io/micronaut/jsonschema/utils/JsonSchemaConfigurationProperties.java
---

# Runtime validators and schema loading

## Module relationships

| Module | Depends on (api) | Purpose |
|---|---|---|
| `json-schema-utils` | `json-schema-annotations` | `JsonSchemaClassPathResourceLoader` (default, composite and configuration loaders), `JsonSchemaResourceUtils`, `JsonSchemaConfiguration` |
| `json-schema-validator` | `micronaut-json-core`, `json-schema-utils` | Own validation engine under `validation.engine` (`JsonSchemaEngine`, `SchemaCompiler`, keyword classes, `Formats`, `Dialect`, bundled metaschemas) and `DefaultJsonSchemaValidator`. New in 2.3.2. |
| `json-schema-validator-networknt` | `json-schema-validator`, `com.networknt` json-schema-validator | `NetworkNtJsonSchemaValidator` replacing the default bean |
| `json-schema-validation` | both of the above | Legacy coordinates; keeps NetworkNT as before 2.3.2. Contains only a compat test. |

Both validator modules run the same shared TCK from `test-suite-validator-tck`.

## API

`JsonSchemaValidator` (`json-schema-validator/.../validation/JsonSchemaValidator.java:44`) has four `validate` overloads returning `Set<? extends ValidationMessage>` (empty when valid): JSON `String` or `Object` plus a `Class<T>` whose generated schema is looked up, or an `Object` plus a schema as `Map` or JSON text. Throws `IllegalArgumentException` when no schema exists for the type, the schema is invalid, or a `$ref` cannot be resolved. Compiled schemas are cached; String/Map schemas are held in a bounded cache.

`JsonSchemaValidatorConfiguration` carries the `micronaut.jsonschema.validation.*` settings, notably `baseUri`, which must equal the processor's `baseUri` when schemas are served over HTTP so references still resolve from the classpath.

## Schema loading

`JsonSchemaConfigurationProperties` binds prefix `micronaut.jsonschema`; `outputLocation` defaults to `schemas`, matching the processor output `META-INF/schemas`. `ConfigurationJsonSchemaClassPathResourceLoader` reads `META-INF/micronaut-configuration-schemas/`, used by the [configuration validator](configuration-validator.md).

## Choosing an implementation

Depend on `micronaut-json-schema-validator` for the dependency-light engine, add `micronaut-json-schema-validator-networknt` to use NetworkNT, or keep `micronaut-json-schema-validation` for the old behaviour. The BOM deliberately does not manage the NetworkNT version (`json-schema-bom/build.gradle`).
