---
title: serde-support
summary: Runtime core - DefaultSerdeRegistry serde lookup and caching, DefaultSerdeIntrospections, the introspection-driven ObjectSerializer/ObjectDeserializer fallback, and built-in serdes for JDK types.
order: 50
sources:
  - serde-support/build.gradle.kts
  - serde-support/src/main/java/io/micronaut/serde/support/DefaultSerdeRegistry.java
  - serde-support/src/main/java/io/micronaut/serde/support/DefaultSerdeIntrospections.java
  - serde-support/src/main/java/io/micronaut/serde/support/serializers/ObjectSerializer.java
  - serde-support/src/main/java/io/micronaut/serde/support/deserializers/ObjectDeserializer.java
  - serde-support/src/main/java/io/micronaut/serde/support/config/SerdeJsonConfiguration.java
---

# serde-support

Artifact `io.micronaut.serde:micronaut-serde-support`. Format modules depend on it with `implementation` scope, so its classes are not part of their public API. It has `compileOnly` dependencies on `micronaut-management` (health serdes) and Jackson Databind (for `JacksonJsonNodeSerde`), which only activate when those are on the application classpath (`serde-support/build.gradle.kts`). It is itself compiled with `serde-processor`, so its own types use generated serdes where eligible.

## Package map

| Package | Contents |
|---|---|
| `io.micronaut.serde.support` | `DefaultSerdeRegistry`, `DefaultSerdeIntrospections`, `DefaultEncoderContext`, `DefaultDecoderContext`, registrars, `AbstractStreamDecoder` (base for format decoders), `LegacyBeansFactory` |
| `...support.serializers` | Runtime object serializers: `ObjectSerializer`, `SerBean`, `SimpleObjectSerializer`, `CustomizedObjectSerializer`, `RuntimeTypeSerializer`, `WrappedObjectSerializer`, `JsonValueSerializer`, `IdReferenceSerializer`, iterable/map/stream/optional serializers, `CoreSerializers` |
| `...support.deserializers` | Runtime object deserializers: `ObjectDeserializer`, `DeserBean`, `SimpleObjectDeserializer`, `SimpleRecordLikeObjectDeserializer`, `SpecificObjectDeserializer`, subtype deserializers (`SubtypedPropertyObjectDeserializer`, `SubtypedExternalPropertyObjectDeserializer`, `SubtypedDeductionDeserializer`, `WrappedObject/ArraySubtypedDeserializer`), `IdentityObjectDeserializer`, `ErrorCatching*` wrappers |
| `...support.deserializers.collect` | Collection and map deserializers (`ArrayList`, `HashSet`, `TreeMap`, `EnumMap`, `ConvertibleValues`, ...) registered by `CoreCollectionsDeserializers` |
| `...support.serdes` | Built-in scalar and JDK serdes: primitives and arrays, `BigDecimal`, `BigInteger`, `Charset`, `InetAddress`, `Duration`, `Instant`, `LocalDate` and other temporals, `Date`, `Calendar`, enums, `JsonNode`, Jackson `JsonNode`, health status, registered via `Serdes` |
| `...support.reference` | Document-id references for `JsonIdentityInfo` / `XmlID` |
| `...support.util` | `TypeKey`, `SerdeArgumentConf`, `SerdeFeatures`, `JsonViewUtil`, JSON-tree decoders/encoders (`JsonNodeDecoder`, `JsonNodeEncoder`), `SubtypeInfo` |
| `...support.config` | `SerdeJsonConfiguration` — `@Secondary` `io.micronaut.json.JsonConfiguration` built from serde config |
| `...support.bind` | `SerdeJsonBeanPropertyBinderExceptionHandler` |

## DefaultSerdeRegistry

`DefaultSerdeRegistry` (`serde-support/src/main/java/io/micronaut/serde/support/DefaultSerdeRegistry.java:73`) is the `@Singleton @BootstrapContextCompatible` implementation of `SerdeRegistry`.

### Construction

1. Collects all `Serializer` and `Deserializer` bean definitions from the `BeanContext` (skipping those declared by `LegacyBeansFactory` and those typed on `Object`); a serde bean without generic type arguments raises `ConfigurationException` (lines 144-174).
2. Registers built-ins as `InternalSerdeBeanDefinition`s: `Serdes.register(...)` (scalar/JDK serdes; `NoClassDefFoundError` is swallowed for optional modules such as `java.sql`), `CoreCollectionsDeserializers.register(...)`, `CoreSerializers.register(...)` (lines 215-237).
3. Creates the fallback `ObjectSerializer`, `ObjectDeserializer` (with an optional `SerdeDeserializationPreInstantiateCallback`) and `ObjectArraySerde`.

### Lookup algorithm (`findSerializer` / `findDeserializer`)

```mermaid
flowchart TD
    start["findDeserializer(Argument)"]
    cache{"TypeKey in<br/>deserializerMap?"}
    obj{"Object or Object[]?"}
    filter["Filter bean definitions<br/>MatchArgumentQualifier.covariant<br/>(contravariant for serializers)"]
    specific["Drop per-type specific serdes<br/>for other types or replaced types"]
    callback{"pre-instantiate<br/>callback bean?"}
    dropgen["Drop specific (generated) serdes"]
    count{"candidates"}
    last["lastChanceResolve:<br/>primary, non-secondary, order"]
    inst["Instantiate: internal value,<br/>SpecificBeanDeserializer,<br/>or beanContext.getBean"]
    fallback["objectArraySerde for arrays,<br/>else ObjectDeserializer"]
    put["cache in deserializerMap"]

    start --> cache
    cache -->|"hit"| put
    cache -->|"miss"| obj
    obj -->|"yes"| put
    obj -->|"no"| filter --> specific --> callback
    callback -->|"yes"| dropgen --> count
    callback -->|"no"| count
    count -->|"1"| inst
    count -->|"many"| last --> inst
    count -->|"0"| fallback
    inst --> put
    fallback --> put
```

Key points (lines 267-367):

- Results are cached per `TypeKey` in `ConcurrentHashMap`s. Serializers are wrapped in `SerializerWrapper` so a single `Serde` bean present in both maps does not cause interface type-check thrashing (line 86).
- A bean whose constructor takes `EncoderContext` / `DecoderContext` runtime arguments (generated serdes) is a *specific* serde: it is instantiated per `createSpecific` call through `SpecificBeanSerializer` / `SpecificBeanDeserializer` rather than as a singleton (lines 439-455, 565-610).
- Specific serdes are only matched against the exact type they declare, never through variance (comment at line 369).
- When several candidates remain, `lastChanceResolve` prefers `@Primary` beans, then drops `@Secondary` beans, then picks the lowest `@Order` value; two candidates with the same order raise `SerdeException("Multiple possible ... found for type ...")` (lines 457-492).
- `findCustomSerializer` / `findCustomDeserializer` / `findNamingStrategy` resolve the classes named in `@Serdeable.Serializable(using=...)` etc. directly from the bean context.
- `newEncoderContext(view)` / `newDecoderContext(view)` return `DefaultEncoderContext` / `DefaultDecoderContext`, overriding `hasView` when a JSON view is active (lines 508-543).
- `cloneWithConfiguration` creates a fresh registry (and thus fresh caches) with replaced configuration.

## DefaultSerdeIntrospections

Looks up `BeanIntrospection`s from `BeanIntrospector.SHARED` (`DefaultSerdeIntrospections.java:54`). A type is serializable if its introspection is enabled for serialization (annotated `@Serdeable`/`@Serdeable.Serializable`, imported, or in `micronaut.serde.included-introspection-packages`). If no introspection is found it throws `IntrospectionException` suggesting `@Serdeable.Serializable` or `@SerdeImport` (line 111). It honours `serAs` / `deserAs` and finds deserializable subtypes for polymorphism.

## Runtime object serdes

These handle every type without a dedicated serde bean.

**`ObjectSerializer.createSpecific`** builds (and caches) a `SerBean` from the introspection and picks: `JsonValueSerializer` (for `@JsonValue`/`@JsonKey`), `SimpleObjectSerializer` (plain properties), `CustomizedObjectSerializer` (unwrapped, any-getter, filters, views, subtypes), `RuntimeTypeSerializer` (when the runtime type may differ), optionally wrapped by `WrappedObjectSerializer` (wrapper/root name) and always by `ErrorCatchingSerializer` / `ErrorCatchingObjectSerializer` (`ObjectSerializer.java:88-180`).

**`ObjectDeserializer.createSpecific`** builds a `DeserBean` and picks: subtype deserializers by inclusion style (property, external property, wrapper object, wrapper array, deduction), `SimpleObjectDeserializer`, `SimpleRecordLikeObjectDeserializer`, `JsonValueDeserializer`, `SpecificObjectDeserializer`, optionally `WrappedObjectDeserializer` and `IdentityObjectDeserializer`, finally wrapped in `ErrorCatchingDeserializer` / `ErrorCatchingUpdatingDeserializer` (`ObjectDeserializer.java:195-272`).

The ErrorCatching wrappers translate failures into `SerdeException`s with a reference path to the failing property.

## Collaborators

- Format modules subclass `AbstractStreamDecoder` / implement `Encoder` and call `registry.newEncoderContext(...)`, `findSerializer(...)`, `createSpecific(...)` (see [Format modules](format-modules.md)).
- `SerdeJsonConfiguration` lets Micronaut HTTP (`JsonConfiguration`) see `alwaysSerializeErrorsAsList` and `arraySizeThreshold`.
