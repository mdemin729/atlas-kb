---
title: serde-api
summary: Public contracts of Micronaut Serialization - Serializer/Deserializer/Serde, Encoder/Decoder, ObjectMapper, SerdeRegistry, @Serdeable/@SerdeImport/@SerdeableGenerated and micronaut.serde.* configuration.
order: 30
sources:
  - serde-api/build.gradle.kts
  - serde-api/src/main/java/io/micronaut/serde/ObjectMapper.java
  - serde-api/src/main/java/io/micronaut/serde/ObjectMappers.java
  - serde-api/src/main/java/io/micronaut/serde/SerdeRegistry.java
  - serde-api/src/main/java/io/micronaut/serde/Serializer.java
  - serde-api/src/main/java/io/micronaut/serde/Encoder.java
  - serde-api/src/main/java/io/micronaut/serde/Decoder.java
  - serde-api/src/main/java/io/micronaut/serde/annotation/Serdeable.java
  - serde-api/src/main/java/io/micronaut/serde/annotation/SerdeableGenerated.java
  - serde-api/src/main/java/io/micronaut/serde/annotation/SerdeImport.java
  - serde-api/src/main/java/io/micronaut/serde/config/SerdeConfiguration.java
  - serde-api/src/main/java/io/micronaut/serde/config/DefaultSerdeConfiguration.java
  - serde-api/src/main/java/io/micronaut/serde/config/annotation/SerdeConfig.java
  - serde-api/src/main/resources/META-INF/services/io.micronaut.json.JsonMapperSupplier
---

# serde-api

Artifact `io.micronaut.serde:micronaut-serde-api`. Every other module depends on it. It exposes `api` dependencies on `micronaut-context`, `micronaut-json-core` and `micronaut-sourcegen-annotations` — the last one because application-generated sources must resolve the retained generated-code marker (`serde-api/build.gradle.kts`).

## Package map

| Package | Contents |
|---|---|
| `io.micronaut.serde` | Core SPI: `Serializer`, `Deserializer`, `Serde`, `ObjectSerializer`, `UpdatingDeserializer`, `Encoder`, `Decoder`, `ObjectMapper`, `SerdeRegistry`, `SerdeIntrospections`, locators, key-matching (`Keys*`), `LimitingStream`, `XmlEncoder`/`XmlDecoder` |
| `io.micronaut.serde.annotation` | `@Serdeable` (+ nested `Serializable` / `Deserializable`), `@SerdeImport`, `@SerdeableGenerated` |
| `io.micronaut.serde.config` | `SerdeConfiguration`, `SerializationConfiguration`, `DeserializationConfiguration`, `CoercionPolicy`, `CoercionMode` and their `@ConfigurationProperties` defaults |
| `io.micronaut.serde.config.annotation` | `@SerdeConfig` — the normalized internal annotation model the processor writes |
| `io.micronaut.serde.config.naming` | `PropertyNamingStrategy` and implementations (snake, kebab, lower/upper camel, lower dot, etc.) |
| `io.micronaut.serde.exceptions` | `SerdeException`, `InvalidFormatException`, `InvalidPropertyFormatException`, `NullValueSerdeException`, reference paths |
| `io.micronaut.serde.reference` | Managed/back reference tracking (`PropertyReferenceManager`) |
| `io.micronaut.serde.util` | Helpers called from generated code (`GeneratedSerde*Util`), `NullableSerde`, `CustomizableSerializer` |

## Core contracts

### Serializer / Deserializer / Serde

`Serializer<T>` (`serde-api/src/main/java/io/micronaut/serde/Serializer.java:44`) is `@Indexed`, so all implementations are discoverable as beans. Its lifecycle has two steps:

1. `createSpecific(EncoderContext, Argument)` — returns a serializer specialized for a concrete argument (generics, annotation metadata). This is where nested serdes and flags are resolved once.
2. `serialize(Encoder, EncoderContext, Argument, T)` — writes a non-null value. Callers encode `null` themselves.

`isEmpty`, `isAbsent`, `isDefault` back the `JsonInclude` `NON_EMPTY` / `NON_ABSENT` / `NON_DEFAULT` rules. `EncoderContext` is a `SerializerLocator`, `PropertyReferenceManager` and `Closeable`; a context lives for exactly one document (`close()` completes it, since 3.2).

`Deserializer<T>` mirrors this with `DecoderContext` and `deserialize` / `deserializeNullable`. `Serde<T>` is both. `UpdatingDeserializer` supports in-place updates (used by `ObjectMapper.updateValue`).

### Encoder / Decoder

The format-neutral streaming abstraction. `Encoder` exposes `encodeObject`, `encodeArray`, `encodeKey`, `finishStructure`, typed `encodeXxx` methods and `encodeNull` (`Encoder.java:37-164`). `Decoder` exposes `decodeObject`, `decodeArray`, `hasNextArrayValue`, `decodeKey`, typed `decodeXxx` methods, `decodeNull`, `decodeArbitrary`, `decodeNode`, `decodeBuffer`, `skipValue`, `finishStructure(boolean)` and `createDeserializationException` (`Decoder.java:41-439`). `KeysAwareEncoder` / `KeysAwareDecoder` and `KeysProvider` allow formats to pre-encode property names (each format registers a `KeysProvider` via `META-INF/services/io.micronaut.serde.KeysProvider`).

### ObjectMapper

`ObjectMapper extends io.micronaut.json.JsonMapper` (`ObjectMapper.java:39`). Additions:

| Method | Purpose |
|---|---|
| `updateValue(...)` (`@Experimental`, 3.1) | Apply a JSON tree/bytes/stream onto an existing mutable value |
| `cloneWithConfiguration(SerdeConfiguration, SerializationConfiguration, DeserializationConfiguration[, SerdeIntrospections])` | Derive a mapper with different config; `null` keeps the old value |
| `getSerdeRegistry()` | Access the backing `SerdeRegistry` |
| `static getDefault()` | Lazily start a reduced `ApplicationContext` and return its `ObjectMapper` |
| `static create(Map, String...)` | Same, but with extra config and bean packages; returns a `CloseableObjectMapper` |

`ObjectMappers` (`ObjectMappers.java:205`) builds that reduced context: only beans whose type names start with `io.micronaut.serde`, `io.micronaut.aop`, `io.micronaut.runtime.context.env` (plus user packages for `create`) are loaded; events, eager beans, environment deduction and default property sources are disabled. `getDefault()` mappers do **not** see custom serdes in user packages.

`SerdeJsonMapperSupplier` is registered as `io.micronaut.json.JsonMapperSupplier` via `META-INF/services`, so Micronaut Core's static `JsonMapper` lookup resolves to `ObjectMapper.getDefault()`.

### SerdeRegistry

`SerdeRegistry` (`SerdeRegistry.java:31`) combines `SerializerLocator`, `DeserializerLocator`, `NamingStrategyLocator` and `ConversionServiceProvider`, plus `newEncoderContext(view)` / `newDecoderContext(view)` and `cloneWithConfiguration`. The implementation is `DefaultSerdeRegistry` in [serde-support](serde-support.md).

## Annotations

| Annotation | Meaning |
|---|---|
| `@Serdeable` | Type may be serialized and deserialized. Meta-annotated with `@Introspected`, `@SerdeConfig`, `@Serdeable.Serializable`, `@Serdeable.Deserializable`. Members `validate` (fail compilation on definition errors, default `true`) and `naming` (a `PropertyNamingStrategy` class). |
| `@Serdeable.Serializable` / `@Serdeable.Deserializable` | One direction only; members `using` (custom serde class), `as` (serialize/deserialize as another type), `validate`, `naming`. |
| `@SerdeImport` | Enable serde for an external type (`value`), all public types of a package (`packageName`, experimental), optionally applying a `mixin`. Repeatable. |
| `@SerdeableGenerated` (`@Experimental`, 3.0) | Make the generated-serde decision explicit: `required` (default `true` = fail compilation if generation impossible), `skip`, `skipSerializer`, `skipDeserializer`. |
| `@SerdeConfig` | Internal normalized metadata model. Jackson, JSON-B, BSON and JAXB annotations are mapped onto its members (`property`, `ignored`, `include`, `typeName`, `typeProperty`, `wrapperProperty`, `pattern`, `views`, `aliases`, XML members such as `xmlAttributeProperty`, and `sourcegen*` members recording generated-serde eligibility and fallback reasons — `SerdeConfig.java:46-343`). Nested marker annotations: `SerUnwrapped`, `SerGetter`, `SerIgnored`, `SerIncluded`, `SerAnyGetter`, `SerSetter`, `SerAnySetter`, `SerError`, `SerManagedRef`, `SerBackRef`, `SerSubtyped`, `SerValue`, `SerKey`, `SerTypeId`, `SerEnumDefaultValue`. |

## Configuration

`DefaultSerdeConfiguration` is `@ConfigurationProperties("micronaut.serde")` and `@BootstrapContextCompatible` (`DefaultSerdeConfiguration.java:37`). Properties (kebab-case keys derived from the constructor parameters):

| Key under `micronaut.serde` | Default | Meaning |
|---|---|---|
| `date-format` | none | Pattern for date serialization |
| `time-write-shape` | `STRING` | `STRING`, `INTEGER` or `DECIMAL` |
| `numeric-time-unit` | `SECONDS` | `LEGACY`, `SECONDS`, `MILLISECONDS`, `NANOSECONDS` |
| `write-binary-as-array` | `true` | `false` lets formats choose (base64 string in JSON) |
| `write-durations-as-strings` | `false` | ISO-8601 durations (3.1) |
| `write-java-util-dates-with-zone-id` | `false` | 3.1 |
| `reject-deprecated-three-letter-time-zone-ids` | `false` | 3.1 |
| `write-date-times-as-strict-i-json` | `false` | JSON-B strict I-JSON temporal form (3.1) |
| `locale`, `time-zone` | none | Defaults for formatting |
| `included-introspection-packages` | `io.micronaut` | Packages whose introspections are serdeable without `@Serdeable` |
| `maximum-nesting-depth` | `LimitingStream.DEFAULT_MAXIMUM_DEPTH` | Depth guard for both directions |
| `inet-address-as-numeric` | `false` | Use `getHostAddress()` |
| `property-naming-strategy` | none | Global naming strategy name |
| `json-view-enabled` | `false` | Respect `@JsonView`; also enabled by `jackson.json-view.enabled` |

Sub-prefixes:

- `micronaut.serde.serialization` (`SerializationConfiguration`): inclusion, `isAlwaysSerializeErrorsAsList`, alphabetical property sorting, sorted map entries, single-element array unwrapping, date timestamp options and `disableGeneratedSerializer` (`SerializationConfiguration.java:48-123`).
- `micronaut.serde.deserialization` (`DeserializationConfiguration`): `isIgnoreUnknown` (default `true`), `getArraySizeThreshold` (default `100`), `isStrictNullable`, `isFailOnNullForPrimitives`, case-insensitive enums/properties, unknown-enum handling, `isRequireAllCreatorParameters`, `disableGeneratedDeserializer`, and the coercion policy (`getCoercionMode`, default `LENIENT`, plus fine-grained `isAcceptStringAsNumber`, `isAcceptNumberAsBoolean`, ...) (`DeserializationConfiguration.java:38-272`).

The `disableGenerated*` switches let an application force the runtime path even when generated serdes exist. Format modules add their own prefixes; see [Format modules](format-modules.md).
