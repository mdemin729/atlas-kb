---
title: Glossary
summary: Definitions of project-specific terms - serde, generated vs runtime serde, specific serde, SerBean/DeserBean, introspection, SerdeConfig, KeysProvider, TCK, parity suite.
order: 90
sources:
  - serde-api/src/main/java/io/micronaut/serde/Serializer.java
  - serde-api/src/main/java/io/micronaut/serde/annotation/SerdeableGenerated.java
  - serde-api/src/main/java/io/micronaut/serde/config/annotation/SerdeConfig.java
  - serde-support/src/main/java/io/micronaut/serde/support/DefaultSerdeRegistry.java
  - serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SimpleSerdeShapeDecision.java
---

# Glossary

| Term | Meaning |
|---|---|
| **Serde** | Serializer + deserializer. Also the interface `io.micronaut.serde.Serde<T>` implementing both. |
| **Encoder / Decoder** | Format-neutral streaming write/read interfaces in `serde-api`; each format module implements them. |
| **ObjectMapper** | `io.micronaut.serde.ObjectMapper`, the serde sub-interface of Micronaut's `JsonMapper`; one bean per format module. |
| **SerdeRegistry** | Lookup of serializers, deserializers and naming strategies by `Argument`; default implementation `DefaultSerdeRegistry`. |
| **Bean introspection** | Compile-time generated metadata (`BeanIntrospection`) giving reflection-free access to constructors, properties and annotations. `@Serdeable` implies `@Introspected`. |
| **`@SerdeConfig`** | Internal annotation model that all Jackson, JSON-B, BSON, JAXB and Jackson XML annotations are mapped onto by the processor. |
| **Generated serde (cserde)** | A `Serde<Name>Serializer` / `Serde<Name>Deserializer` class written at compile time by `SerdeSourceGenVisitor` with Micronaut Sourcegen for simple shapes. `AGENTS.md` calls them "Sourcegen-based cserdes". |
| **Runtime serde / runtime fallback** | The introspection-driven `ObjectSerializer` / `ObjectDeserializer` path used when no generated or custom serde exists. Still reflection-free. |
| **Shape / ShapeKind** | Classification of a type for source generation: `RECORD`, `CONSTRUCTOR_BEAN`, `DEFAULT_CONSTRUCTOR_BEAN`, `ENUM`, `UNSUPPORTED`. |
| **Fallback reason** | Why a type cannot get a generated serde (e.g. `UNWRAPPED`, `SUBTYPED`, `ANY_GETTER`); recorded in `sourcegen*` members of `@SerdeConfig`. |
| **Specific serde** | A serde bean whose constructor takes `EncoderContext`/`DecoderContext` and `Argument`; the registry creates one per `createSpecific` call (`SpecificBeanSerializer`/`SpecificBeanDeserializer`) and only for the exact declared type. Generated serdes are specific serdes. |
| **`createSpecific`** | Method on `Serializer`/`Deserializer` returning a variant specialised for a concrete `Argument`; where nested serdes and flags are resolved once. |
| **SerBean / DeserBean** | Cached runtime models of a type's serializable/deserializable properties, built from its introspection in `serde-support`. |
| **TypeKey** | Cache key for the registry's serializer/deserializer maps. |
| **EncoderContext / DecoderContext** | Per-document context: serde lookup, views, managed/back reference tracking, conversion service. Closed after each document. |
| **KeysProvider** | SPI (`META-INF/services/io.micronaut.serde.KeysProvider`) letting a format pre-encode property names for faster key writing/matching. |
| **Coercion policy** | Deserialization rules for accepting e.g. strings as numbers; `micronaut.serde.deserialization` `coercion-mode` (`LENIENT` default) plus per-rule flags. |
| **`@SerdeImport`** | Make an external (third-party) type serdeable, optionally with a mixin. |
| **TCK** | Technology Compatibility Kit. Here: internal shared test kits (`serde-tck`, `serde-tck-tests`, per-format TCKs) and the official Jakarta JSON-P / JSON-B TCKs. |
| **Parity suite** | A `test-suite-*` project that runs the same TCK against Micronaut Serialization and against Jackson Databind (or the JAXB RI) to verify identical behaviour. |
| **OSON** | Oracle's binary JSON format, handled by `serde-oracle-jdbc-json` via `oracle.sql.json`. |
| **Bootstrap-context compatible** | `@BootstrapContextCompatible` beans usable in Micronaut's bootstrap (distributed config) context; applies to core config, registry and the JSON mappers. |
