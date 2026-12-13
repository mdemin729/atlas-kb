---
title: Serde core (serde-api and serde-support)
summary: The public serialization API (Serde, Encoder, Decoder, ObjectMapper, @Serdeable, config, CoercionPolicy) and serde-support's DefaultSerdeRegistry lookup rules, runtime object serdes and built-in serdes.
order: 20
sources:
  - serde-api
  - serde-support
  - serde-api/src/main/java/io/micronaut/serde/ObjectMapper.java
  - serde-api/src/main/java/io/micronaut/serde/SerdeRegistry.java
  - serde-api/src/main/java/io/micronaut/serde/Serializer.java
  - serde-api/src/main/java/io/micronaut/serde/config/CoercionPolicy.java
  - serde-api/src/main/java/io/micronaut/serde/config/SerdeConfiguration.java
  - serde-support/src/main/java/io/micronaut/serde/support/DefaultSerdeRegistry.java
  - serde-support/src/main/java/io/micronaut/serde/support/DefaultSerdeIntrospections.java
  - serde-support/build.gradle.kts
---

# Serde core (serde-api and serde-support)

```mermaid
flowchart LR
    fmt["format module<br/>(ObjectMapper + Encoder/Decoder)"] -->|"findSerializer / findDeserializer"| reg["DefaultSerdeRegistry"]
    reg -->|"declared beans, generated serdes"| beans["Serializer / Deserializer beans"]
    reg -->|"built-in"| builtin["Serdes, CoreSerializers,<br/>CoreCollectionsDeserializers"]
    reg -->|"fallback"| obj["ObjectSerializer /<br/>ObjectDeserializer"]
    obj --> intro["DefaultSerdeIntrospections<br/>(BeanIntrospector)"]
```

## serde-api

Package `io.micronaut.serde` (artifact `micronaut-serde-api`). It extends Micronaut's `io.micronaut.json.JsonMapper` and defines every contract the other modules implement.

| Area | Types |
|---|---|
| Mapper | `ObjectMapper` (extends `JsonMapper`), `ObjectMappers` (package-private), `SerdeJsonMapperSupplier` |
| Core contracts | `Serializer`, `Deserializer`, `Serde`, `ObjectSerializer`, `UpdatingDeserializer`, `FormattedSerde`/`FormattedSerializer`/`FormattedDeserializer`, `PropertyFilter` |
| Streaming | `Encoder`, `Decoder`, `KeysAwareEncoder/Decoder`, `Keys`, `KeysProvider`, `KeyDescriptor`, `WrappedEncoder/Decoder`, `DelegatingDecoder`, `XmlEncoder/XmlDecoder`, `LimitingStream` |
| Lookup | `SerdeRegistry`, `SerializerLocator`, `DeserializerLocator`, `NamingStrategyLocator`, `SerdeIntrospections` |
| Annotations | `annotation/Serdeable`, `SerdeImport`, `SerdeableGenerated`, `config/annotation/SerdeConfig` |
| Config | `config/SerdeConfiguration` (`micronaut.serde`), `SerializationConfiguration`, `DeserializationConfiguration`, `CoercionMode`, `CoercionPolicy`, `Default*Configuration` implementations |
| Naming | `config/naming/*Strategy` (identity, snake, kebab, lower/upper camel, lower case, lower dot, upper camel with spaces) |
| Errors | `exceptions/SerdeException`, `InvalidFormatException`, `InvalidPropertyFormatException`, `NullValueSerdeException`, `RuntimeSerdeException`, `exceptions/path/*` |
| Helpers for generated code | `util/GeneratedSerde{Enum,Exception,Fallback,Inclusion,Lazy}Util`, `SerdePropertyAccess`, `NullableSerde`, `NullableDeserializer`, `CustomizableSerializer/Deserializer` |
| References | `reference/*` (`AbstractPropertyReferenceManager`, `PropertyReference`, `SerializationReference`) for managed/back references |

### Serializer and encoder context

`Serializer<T>` has `serialize(Encoder, EncoderContext, Argument, T)`, which is never called with `null` ("callers should encode null values directly", `serde-api/.../Serializer.java:61`), and `createSpecific(context, type)`, which returns a serializer specialised for a concrete `Argument` (default: `this`). `isEmpty`, `isAbsent` and `isDefault` back `@JsonInclude` NON_EMPTY, NON_ABSENT and NON_DEFAULT. `EncoderContext` is `Closeable`: mappers create one per document and close it after the root value, so managed references and object identities do not leak between documents. `withFeatures(...)` derives a `FeatureEncoderContext` with annotation-overridden `SerializationConfiguration.Feature`s; `hasView(...)` defaults to `true`.

### ObjectMapper

`ObjectMapper` adds to `JsonMapper`: `cloneWithConfiguration(...)` (default returns `this`; format modules override it to rebuild the registry with new config), `getSerdeRegistry()` (default throws `UnsupportedOperationException`), the experimental `updateValue(...)` family (since 3.1: overrides are turned into a `JsonNode` tree and applied via `updateValueFromTree`; implementations may reject immutable, creator-only or builder-only values) and static `getDefault()` / `create(Map, String...)`. `ObjectMappers` backs those: `getDefault()` lazily starts a shared `ApplicationContext` limited to packages `io.micronaut.serde`, `io.micronaut.aop` and `io.micronaut.runtime.context.env`, and `create` starts a new one returning a `CloseableObjectMapper`. Prefer injection; `getDefault()` knows no user-defined serdes.

### Coercion

`CoercionPolicy` (since 3.2) models which scalar coercions a `Decoder` may perform. `LENIENT` (default) allows all, `STRICT` none, and `fromConfiguration(DeserializationConfiguration)` builds one from `isAcceptFloatAsInt`, `isAcceptStringAsNumber`, `isAcceptBooleanAsNumber`, `isAcceptNumberAsBoolean`, `isAcceptStringAsBoolean`, `isAcceptScalarAsString` and `isUnwrapSingleValueArrays` (the `DeserializationConfiguration` defaults derive from `getCoercionMode() != CoercionMode.STRICT`). The policy precomputes, per target (`INTEGER`, `DECIMAL`, `BOOLEAN`, `STRING`, `CHAR`), a bit set of acceptable value shapes, so a decoder checks one mask per value. A decoder that receives a policy must pass it to decoders it creates, including in `decodeBuffer()`.

### Limits

`LimitingStream` enforces the nesting depth (`DEFAULT_MAXIMUM_DEPTH = 1024`, configurable with `micronaut.serde.maximum-nesting-depth`). Encoders either call `increaseDepth()`/`decreaseDepth()` (same-object pattern) or build children with `childLimits()`. The exception message names the config property.

### SerdeConfiguration highlights

Prefix `micronaut.serde`. Notable members (`serde-api/.../config/SerdeConfiguration.java`): `timeWriteShape` (default `STRING`), `numericTimeUnit` (`SECONDS`), `writeBinaryAsArray` (default `true`: byte arrays as number arrays), `writeDurationsAsStrings`, `writeJavaUtilDatesWithZoneId`, `rejectDeprecatedThreeLetterTimeZoneIds`, `writeDateTimesAsStrictIJson` (the last four since 3.1.0), `includedIntrospectionPackages` (default `io.micronaut`) and `maximumNestingDepth`.

### Helpers for generated code

Generated serdes (see [Annotation processor](serde-processor.md)) call `GeneratedSerdeFallbackUtil.withRuntimeObjectFallback(...)`: the generated serializer or deserializer is used only when the active features are the default set (`SerializationConfiguration.DEFAULT_FEATURES` / `DeserializationConfiguration.DEFAULT_FEATURES`), no runtime naming strategy is configured, the serializer config does not sort properties alphabetically, and the type has no customising annotation metadata. Otherwise the call resolves `Object` through the context and returns `ObjectSerializer`/`ObjectDeserializer.createSpecific(...)`. Enum variants (`withRuntimeEnumFallback`) fall back only on feature-override metadata.

## serde-support

Package `io.micronaut.serde.support` (artifact `micronaut-serde-support`).

### DefaultSerdeRegistry

`@Singleton` implementation of `SerdeRegistry` (`serde-support/.../DefaultSerdeRegistry.java`). At construction it collects `Serializer` and `Deserializer` bean definitions from the `BeanContext` (skipping those declared by `LegacyBeansFactory` and those whose type argument is `Object`; a bean without generic type arguments raises `ConfigurationException`), then registers built-ins: `Serdes.register` (scalars, arrays, `java.time`, `Optional`, `Enum`, JSON nodes, `Calendar`, SQL types; `JacksonJsonNodeSerde` only if its class links), `CoreCollectionsDeserializers.register` and `CoreSerializers.register` (map, iterable, optional values, stream). Built-ins are wrapped in `InternalSerdeBeanDefinition` with order 10 when they have none, so user beans outrank them.

`findSerializer` / `findDeserializer` resolve in this order and cache by `TypeKey` (`serializerMap` values are wrapped in `SerializerWrapper` to avoid interface type-check thrashing):

1. Cache hit.
2. `Object` -> the registry's `ObjectSerializer` / `ObjectDeserializer`; `Object[]` -> `ObjectArraySerde`.
3. Candidates by `MatchArgumentQualifier.contravariant` (serializers) or `covariant` (deserializers).
4. `withoutSpecificSerdesForOtherTypes`: a "specific" bean (one whose constructor takes `(EncoderContext|DecoderContext, Argument)`, i.e. a generated serde created per type) is dropped unless it declares exactly the requested type. This stops a generated subtype deserializer being used for a supertype (it cannot resolve the discriminator) and a generated supertype serializer being used for a subtype (it would drop subtype properties).
5. `withoutSpecificSerdesReplacedForType`: a bean declared for exactly the requested type (hand-written serde) replaces a generated one.
6. For deserializers only, if a `SerdeDeserializationPreInstantiateCallback` bean exists, all specific (generated) deserializers are removed, because only the runtime object deserializers invoke the callback.
7. One candidate wins; several go to `lastChanceResolve`: primary beans, then non-`@Secondary`, then lowest `@Order`; equal order throws `SerdeException("Multiple possible ...")`.
8. No candidate: arrays use `ObjectArraySerde`, everything else the runtime object serde.

`cloneWithConfiguration(...)` builds a new `DefaultSerdeRegistry`, which is how callers such as the JSON-B provider get a mapper with its own configuration. `newEncoderContext(view)` / `newDecoderContext(view)` return `DefaultEncoderContext` / `DefaultDecoderContext`, overriding `hasView` when a view class is given (`candidate.isAssignableFrom(view)`).

### Runtime object serdes

When nothing more specific exists, `serializers/ObjectSerializer` and `deserializers/ObjectDeserializer` work from `BeanIntrospection` metadata.

- **Serialization** (`ObjectSerializer.createSpecificInternal`): builds a cached `SerBean`; chooses `SimpleObjectSerializer` for simple beans, `JsonValueSerializer` for `@JsonValue` (or `@JsonKey` when serializing keys) and `CustomizedObjectSerializer` otherwise; wraps with `RuntimeTypeSerializer` for subtyped beans, then the wrapper-object/array serializers, `IdentityObjectSerializer` for document-scoped object identity, and finally `ErrorCatchingObjectSerializer`/`ErrorCatchingSerializer`. No introspection leads to a `RuntimeTypeSerializer` that resolves by runtime class. `Object`/generic placeholder types produce a dynamic `RuntimeTypeSerializer`.
- **Deserialization** (`ObjectDeserializer.findDeserializer`): picks `SimpleObjectDeserializer`, `SimpleRecordLikeObjectDeserializer` (also used for Kotlin data classes), `DelegatingObjectDeserializer`, `JsonValueDeserializer` or `SpecificObjectDeserializer` from flags on the cached `DeserBean`, then `WrappedObjectDeserializer`, `IdentityObjectDeserializer`, and `ErrorCatchingDeserializer` (or `ErrorCatchingUpdatingDeserializer` for `UpdatingDeserializer`). Subtypes (`createSubtypeDeserializer`) become `SubtypedDeductionDeserializer`, `WrappedObjectSubtypedDeserializer`, `WrappedArraySubtypedDeserializer`, `SubtypedPropertyObjectDeserializer` (PROPERTY and EXISTING_PROPERTY) or `SubtypedExternalPropertyObjectDeserializer`, by discriminator type. Resolution is skipped for leaf types that carry subtype metadata but have neither registered subtypes nor a default type (BSON `@BsonDiscriminator` case, avoids failing under `subtypes-require-default-impl=true`). Bean models are memoised and initialised under a `ReentrantLock` to tolerate recursive types.
- `Object` as a target deserializes through `decoder.decodeArbitrary()` (maps, lists, numbers, strings, booleans).

### Introspections

`DefaultSerdeIntrospections` looks up `BeanIntrospection`s from `BeanIntrospector.SHARED`. A type is usable for serialization/deserialization when it is under `includedIntrospectionPackages`, has the `Serdeable.Serializable`/`Deserializable` stereotype (honouring `enabled=false`), or is enabled by a `@SerdeImport` entry. Serialization may redirect through `serAs`, deserialization through `deserAs`, `@Serdeable.Deserializable(as=...)` or `@DefaultImplementation` (unless subtype config controls it). Failure messages tell users to add `@Serdeable` or `@SerdeImport`.

### Decoder base classes and other beans

| Type | Role |
|---|---|
| `AbstractStreamDecoder` | Base for token-stream decoders (`YamlDecoder`); subclasses supply `currentToken()` / `nextToken()`. Applies `CoercionPolicy` through per-target shape masks, unwraps single-value arrays, and can materialise subtrees as `JsonNode`. A subclass over a forward-only reader must override `isCurrentNumberFloat()`. |
| `AbstractDecoderPerStructureStreamDecoder` | Variant of the base that uses a separate child decoder per array or object (`createChildDecoder()`); `BsonReaderDecoder` extends it. |
| `SerdeRegistrar`, `SerializerRegistrar`, `DeserializerRegistrar` | Let built-in classes advertise the `Argument` types they handle and an order. |
| `LegacyBeansFactory` | `@Factory` that keeps the old injectable beans working: `@Any @Prototype` providers for `Serde<T>`, `Serializer<T>`, `Deserializer<T>` at an injection point (delegating to the registry) plus singletons for `ObjectSerializer`, `ObjectDeserializer`, `ObjectArraySerde` and several time serdes. |
| `config/SerdeJsonConfiguration` | `@Secondary` `JsonConfiguration` bridging `isAlwaysSerializeErrorsAsList` and `getArraySizeThreshold`. |
| `bind/SerdeJsonBeanPropertyBinderExceptionHandler` | Turns `InvalidFormatException` into a `ConversionErrorException` for configuration binding. |
| `AdditionalSerdes` | `@SerdeImport` for `ThreadInfo`, `LockInfo`, `StackTraceElement` (management endpoints). |
| `serdes/HealthStatusSerde`, `deserializers/HealthResultDeserializer` | Optional management serdes guarded by `@Requires(classes = ...)`; `management` is `compileOnly`. |
| `reference/DocumentIdReference` and friends | Document-scoped id references used by object identity. |

Related: [Annotation processor](serde-processor.md), [Format modules](format-modules.md), [Flows](../flows.md).
