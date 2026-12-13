---
title: Serde core (serde-api and serde-support)
summary: The public serialization API (Serde, Encoder, Decoder, ObjectMapper, @Serdeable, config) and the default runtime registry and built-in serdes.
order: 20
sources:
  - serde-api/src/main/java/io/micronaut/serde/ObjectMapper.java
  - serde-api/src/main/java/io/micronaut/serde/SerdeRegistry.java
  - serde-api/src/main/java/io/micronaut/serde/config/SerdeConfiguration.java
  - serde-support/src/main/java/io/micronaut/serde/support/DefaultSerdeRegistry.java
  - serde-support/build.gradle.kts
---

# Serde core (serde-api and serde-support)

## serde-api

Package `io.micronaut.serde` (artifact `micronaut-serde-api`). It extends Micronaut's `io.micronaut.json.JsonMapper`.

| Area | Types |
|---|---|
| Mapper | `ObjectMapper` (extends `JsonMapper`; adds experimental `updateValue(...)` since 3.1 that merges overrides through a JSON tree), `ObjectMappers`, `SerdeJsonMapperSupplier` |
| Core contracts | `Serializer`, `Deserializer`, `Serde`, `ObjectSerializer`, `UpdatingDeserializer`, `FormattedSerde`/`FormattedSerializer`/`FormattedDeserializer` |
| Streaming | `Encoder`, `Decoder`, `KeysAwareEncoder/Decoder`, `WrappedEncoder/Decoder`, `XmlEncoder/XmlDecoder`, `LimitingStream` (format-neutral read/write primitives) |
| Lookup | `SerdeRegistry`, `SerializerLocator`, `DeserializerLocator`, `NamingStrategyLocator`, `SerdeIntrospections` |
| Annotations | `annotation/Serdeable`, `SerdeImport` (enable external classes), `SerdeableGenerated`, `config/annotation/SerdeConfig` (the normalized metadata every other annotation maps to) |
| Config | `config/SerdeConfiguration` (prefix `micronaut.serde`), `SerializationConfiguration` (`micronaut.serde.serialization`), `DeserializationConfiguration` (`micronaut.serde.deserialization`), `CoercionMode`/`CoercionPolicy` |
| Naming | `config/naming/*Strategy` (snake, kebab, upper/lower camel, etc.) |
| Errors | `exceptions/SerdeException`, `InvalidFormatException`, path types in `exceptions/path` |
| Helpers for generated code | `util/GeneratedSerde*Util`, `SerdePropertyAccess`, `NullableSerde` |
| References | `reference/*` support Jackson-style managed/back references |

## serde-support

Package `io.micronaut.serde.support` (artifact `micronaut-serde-support`).

- `DefaultSerdeRegistry` (`@Singleton`) implements `SerdeRegistry`: finds a serde for an `Argument` from user beans, generated serdes, built-in serdes (`serdes/`, `deserializers/` sub-packages) or runtime object serdes built from bean introspections. A serde bean declared for the exact type wins over a generated one; a generated one is only used for exactly its declared type, never via variance.
- `DefaultEncoderContext` / `DefaultDecoderContext` carry registry, features and config during a run.
- `DefaultSerdeIntrospections` resolves bean introspections; `AbstractStreamDecoder` and `AbstractDecoderPerStructureStreamDecoder` are shared decoder bases.
- `SerdeRegistrar`, `SerializerRegistrar`, `DeserializerRegistrar` let modules register serdes.
- Optional serdes for Micronaut management types (`HealthStatusSerde`, `HealthResultDeserializer`) are guarded by `@Requires(classes = ...)`; `management` is `compileOnly`.

Related: [Annotation processor](serde-processor.md), [Format modules](format-modules.md), [Flows](../flows.md).
