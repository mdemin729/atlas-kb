---
title: Format modules
summary: Per-format implementations of Encoder/Decoder/ObjectMapper - Jackson JSON, CBOR, YAML, JSON-P, JSON-B, BSON, XML, properties, protobuf, Oracle JSON - with config prefixes and the internals of jackson, jsonb and yaml.
order: 40
sources:
  - serde-jackson
  - serde-jsonb
  - serde-yaml
  - serde-jackson/src/main/java/io/micronaut/serde/jackson/JacksonJsonMapper.java
  - serde-jackson/src/main/java/io/micronaut/serde/jackson/JacksonDecoder.java
  - serde-jsonb/build.gradle.kts
  - serde-jsonb/src/main/java/io/micronaut/serde/jsonb/MicronautJsonbProvider.java
  - serde-jsonb/src/main/java/io/micronaut/serde/jsonb/JsonbFactory.java
  - serde-yaml/src/main/java/io/micronaut/serde/yaml/YamlObjectMapper.java
  - serde-yaml/src/main/java/io/micronaut/serde/yaml/YamlMediaTypes.java
  - serde-jsonp/build.gradle.kts
  - serde-jackson-cbor/src/main/java/io/micronaut/serde/cbor/CborMediaTypes.java
  - serde-properties/build.gradle.kts
---

# Format modules

Each module supplies an `Encoder`/`Decoder` pair over a format library and (usually) an `ObjectMapper`. All reuse `serde-api` and `serde-support` ([Serde core](serde-core.md)); the mapper resolves serializers through the `SerdeRegistry` and the format code only moves tokens.

| Module (artifact `micronaut-serde-…`) | Package | Key classes | Backing library | Config prefix |
|---|---|---|---|---|
| `jackson` | `io.micronaut.serde.jackson` | `JacksonJsonMapper` (`@Singleton @Primary`), `JacksonObjectMapper`, `JacksonEncoder`, `JacksonDecoder`, `JacksonKeysProvider`, `SerdeJacksonConfiguration` | Jackson core (`tools.jackson.core`, Jackson 3 packages) + annotations; no databind | `micronaut.serde.jackson` |
| `jackson-cbor` | `io.micronaut.serde.cbor` | `CborObjectMapper`, `CborMessageHandler`, `CborMediaTypes` (`application/cbor`) | `jackson-dataformat-cbor` | `micronaut.serde.cbor` |
| `yaml` | `io.micronaut.serde.yaml` | `YamlObjectMapper`, `YamlEncoder`, `YamlDecoder`, `YamlMessageHandler`, `YamlMediaTypes` | SnakeYAML Engine (event API only) | `micronaut.serde.format.yaml` |
| `jsonp` | `io.micronaut.serde.json.stream` | `JsonStreamMapper`, `JsonParserDecoder`, `JsonStreamEncoder`, GraalVM `JsonpFeature` | Jakarta JSON-P API + Eclipse Parsson | – |
| `jsonp-impl` | `io.micronaut.serde.jsonp` | `MicronautJsonProvider`, `Patch`, `MergePatch`, `PatchBuilder` | Jakarta JSON-P API | – |
| `jsonb` | `io.micronaut.serde.jsonb` | `MicronautJsonbProvider`, `MicronautJsonbReflectionProvider`, `JsonbFactory`, `JsonbConfiguration`, runtime introspection and adapter bridges | Jakarta JSON-B API over the `jackson` module | `micronaut.serde.jsonb` |
| `bson` | `io.micronaut.serde.bson` | `BsonJsonMapper`, `BsonBinaryMapper`, `BsonReaderDecoder`, `BsonWriterEncoder`, custom serdes | `org.mongodb` bson | – |
| `stax-xml` / `woodstox-xml` | `io.micronaut.serde.xml` | `XmlObjectMapper`, `XmlStaxEncoder/Decoder`, `XmlSerdeConfiguration` (woodstox just adds the Woodstox implementation) | StAX | `micronaut.serde.format.xml` |
| `properties` | `io.micronaut.serde.properties` | `PropertiesMapper`, `PropertiesWriter`, `PropertiesTreeAdapter` | uses `serde-jsonp` internally | `micronaut.serde.format.properties` |
| `protobuf` | `io.micronaut.serde.protobuf` | `ProtobufMapper`, `ProtobufEncoder/Decoder`, `ProtoSchema`, annotations `@ProtoField`, `@ProtoType` | own wire implementation (`protobuf/wire`) | – |
| `oracle-jdbc-json` | `io.micronaut.serde.oracle.jdbc.json` | `OracleJdbcJsonTextObjectMapper`, `OracleJdbcJsonBinaryObjectMapper`, Oracle date/time serdes | Oracle JDBC driver JSON | – |

Only `jackson`, `jsonb` and `yaml` are described in depth below; the other rows come from build files and class names and were not read in detail.

## serde-jackson: the default JSON mapper

```mermaid
flowchart LR
    call["readValue / writeValue"] --> mapper["JacksonJsonMapper"]
    mapper -->|"newEncoderContext / newDecoderContext per document"| reg["SerdeRegistry"]
    mapper -->|"JsonFactory parser / generator"| core["jackson-core streaming"]
    core --> dec["JacksonDecoder (KeysAwareDecoder)"]
    core --> enc["JacksonEncoder (KeysAwareEncoder)"]
    reg --> ser["Serializer / Deserializer"]
    dec --> ser
    enc --> ser
```

- **`JacksonJsonMapper`** (`serde-jackson/src/main/java/io/micronaut/serde/jackson/JacksonJsonMapper.java:84`) is `@Internal @Singleton @Primary @BootstrapContextCompatible` and implements `JacksonObjectMapper` (an `ObjectMapper` that can also `cloneWithConfiguration(SerdeJacksonConfiguration)`). It is immutable: `createSpecific(Argument)`, `cloneWithViewClass` and the `cloneWithConfiguration` variants build new instances. `createSpecific` pre-resolves the serializer and deserializer for a type (falling back to `this` for unknown types) so repeated calls skip lookup.
- **Per-document contexts**: every read and write opens a fresh context from the registry inside try-with-resources, then resolves `context.findSerializer(argument).createSpecific(context, argument)`; so managed references and object identities never cross documents. The view class comes from `JsonViewUtil.extractView`.
- **Factory configuration**: `buildJsonFactory` applies `SerdeJacksonConfiguration` maps (`jsonReadFeatures`, `jsonWriteFeatures`, `jsonFactoryFeatures`, `streamReadFeatures`, `streamWriteFeatures`) to a `JsonFactory` with the thread-local recycler pool; `prettyPrint` selects a generator with `DefaultPrettyPrinter`.
- **Output buffers**: `writeValueAsBytes` starts from an adaptive first block (`outputSizeHint`, capped at `1 << 17`), growing it when a payload overflowed, to avoid reallocations on steady-state payloads.
- **Trees and updates**: `writeValueToTree`/`readValueFromTree` use `JsonNodeTreeCodec` from Micronaut's `jackson-core` support. `updateValue` requires the resolved deserializer to be an `UpdatingDeserializer`; otherwise it retries with the runtime object deserializer and throws `UnsupportedOperationException` if that is not updating either. A JSON `null` overlay is ignored.
- **Reactive parsing**: `createReactiveParser` returns a `JacksonCoreProcessor`.
- **Coercion**: the mapper computes a `CoercionPolicy` from the decoder context's `DeserializationConfiguration` and hands it to `JacksonDecoder.create(parser, limits, policy)`; the policy-less overload uses `CoercionPolicy.LENIENT`.
- **`JacksonDecoder`** implements `KeysAwareDecoder` directly (not `AbstractStreamDecoder`) and extends `LimitingStream`. It reads one token ahead (`peekedToken`), and for generated serdes matches property names against precompiled `Keys` using Jackson's `PropertyNameMatcher` (`decodeKey(Keys)` returns an index, `MATCH_END_OBJECT` or an unknown-name marker), with a sequential-index fast path. `JacksonKeysProvider` builds that matcher (case-insensitive variant via `constructCINameMatcher`) and the `SerializableString[]` used by `JacksonEncoder` to write keys without re-encoding. It uses `INT_CANARY`/`LONG_CANARY` values with `nextIntValue`/`nextLongValue` to detect when the fast path cannot parse a number.
- **`JacksonEncoder`** is an abstract class with `ArrayEncoder`/`ObjectEncoder` children and a `ReuseChildEncoder` root; `checkChild()` throws `IllegalStateException` if a child encoder is still open or already finished.

## serde-jsonb: Jakarta JSON-B on top of serde

`serde-jsonb` implements the JSON-B API (`jakarta.json.bind.spi.JsonbProvider`) with Micronaut Serialization instead of Eclipse Yasson. The build includes a check task `assertNoYassonDependency` that fails if `org.eclipse:yasson` is on the runtime classpath (`serde-jsonb/build.gradle.kts`). Dependencies: `serde-api` (`api`), `serde-jackson`, `serde-support`, `serde-jsonp-impl` (`implementation`), JSON-B and JSON-P APIs. The module runs the annotation processor itself.

| Class | Role |
|---|---|
| `MicronautJsonbProvider` | `JsonbProvider` whose `Builder` creates `MicronautJsonb`, a `Jsonb` that reads and writes through the **generated/registry serde path**: `readGenerated` finds `registry.newDecoderContext(null).findDeserializer(...).createSpecific(...)`, wraps a `JacksonDecoder` in `JsonbDecoder`; `writeGenerated` wraps a `JacksonEncoder` in `JsonbEncoder` (package-private records that apply JSON-B scalar rules such as `BinaryDataStrategy`). |
| `MicronautJsonbReflectionProvider` | Subclass-style provider with a reflection fallback for JSON-B features the serde model cannot express. **This is the provider registered in `serde-jsonb/src/main/resources/META-INF/services/jakarta.json.bind.spi.JsonbProvider`.** |
| `JsonbFactory` | `@Factory` producing the context `JsonbConfig` (`@Requires(missingBeans = JsonbConfig.class)`, collecting `JsonbAdapter`, `JsonbSerializer`, `JsonbDeserializer` and `PropertyVisibilityStrategy` beans) and the `Jsonb` singleton. |
| `JsonbConfiguration` | `micronaut.serde.jsonb`: `reflection` = `OFF` (default), `ON` or `AUTO`; also `additional-packages`. |
| `JsonbRuntimeIntrospectionResolver`, `JsonbRuntimeBeanIntrospection`, `JsonbRuntimeProperty`, `JsonbRuntimeBeanConstructor` | Build runtime `BeanIntrospection`s for classes with no build-time introspection; return empty for generated-introspection classes so normal lookup stays preferred. Cached per type, with a separate cache for per-call visibility strategies. |
| `JsonbFallbackCodec` | Thin bounded adapter over normal registry codecs for fallback paths; "must not grow type-specific conversion rules". |
| `JsonbConfiguredSerde`, `JsonbTypeAdapterSerde`, `JsonbTypeSerializerBridge`, `JsonbTypeDeserializerBridge`, `JsonbBridgeSupport`, `JsonbJsonpBridge`, `JsonpValueSerde`, `JsonbTypeInfoSupport`, `JsonbScalarTypes`, `JsonbReflectionUtil`, `JsonbRuntimeCustomizations`, `JsonbSerdeConfig` | Bridge JSON-B adapters, serializers/deserializers, JSON-P values and polymorphism into serde metadata. |

Selection logic in `JsonbFactory.jsonb(...)`: `MicronautJsonb.hasReflectionOnlyFeatures(config)` is true when the `JsonbConfig` sets a property visibility strategy, adapters, serializers, deserializers, or `PropertyOrderStrategy.REVERSE`. With `reflection=ON`, or `AUTO` and such a feature, the reflection provider is used. With `OFF` and such a feature, creation fails with a `JsonbException` that names the `micronaut.serde.jsonb.reflection` property. Otherwise the plain provider is used, which clones the injected `ObjectMapper` with `JsonbSerdeConfiguration`, `JsonbSerializationConfiguration` and `JsonbDeserializationConfiguration` overlays so the application mapper is not mutated.

Standalone use (`JsonbBuilder.create()`) builds a private mapper with `ObjectMapper.create(properties, additionalPackages)`; `JsonbConfig.FORMATTING` maps to `micronaut.serde.jackson.pretty-print`. The mapper checks whether a generated serde can be created per `Argument` and caches the answer in a bounded `ConcurrentLinkedHashMap` (256 entries), because failed lookups are exception-heavy. Strict I-JSON mode rejects top-level scalars. The README states that CI runs the JSON-P 2.1 and JSON-B 3.0 TCKs (`json-tck.yml`).

## serde-yaml: YAML as an event source and sink

The module is new in 3.2.0 (`serde-yaml/build.gradle.kts`: binary compatibility enabled after 3.2.0). SnakeYAML Engine is used only for its low-level event parser and emitter; object mapping stays in serde (`YamlObjectMapper` Javadoc).

- **`YamlObjectMapper`**: `@Named("yaml") @Secondary @Singleton ObjectMapper` (`YamlObjectMapper.YAML = "yaml"`), so the JSON `@Primary` mapper stays the default; inject it with `@Named("yaml")` or by concrete type. Reads create a `YamlDecoder` over the stream, then use the same per-document context pattern as the Jackson mapper. Tree operations use `JsonNodeDecoder`/`JsonNodeEncoder` from `serde-support`. Writes use `YamlEncoder` in try-with-resources.
- **`YamlDecoder`** extends `AbstractStreamDecoder`. It reads exactly one document (root may be a mapping, sequence or scalar); more than one document throws `SerdeException("Multiple YAML documents were found ...")`, an empty input throws "No YAML document found in the input". Encoding is detected from the byte-order mark through `Parse.parseInputStream`. Plain scalars are typed with the YAML 1.2 core schema (`CoreSchema` in `YamlReadSettings`); quoted scalars are always strings; legacy YAML 1.1 words (`yes`, `no`, `on`, `off`, any case variant in `LEGACY_BOOLEANS`) are strings when `booleanAsStrings` is true.
- **`YAMLAnchorReplayingParser`** wraps the event iterator and resolves anchors, aliases and `<<` merge keys by replaying recorded events. A key the enclosing mapping defines itself beats a merged key; earlier mappings in a merged sequence beat later ones; merged entries are emitted at the end of the enclosing mapping. Hard limits guard against alias bombs: `MAX_EVENTS`, `MAX_ANCHORS`, `MAX_MERGES`, `MAX_REFS` (9999 each) and `MAX_EXPANDED_EVENTS = 1_000_000` for the whole document.
- **`SerdeYamlConfiguration`** (`micronaut.serde.format.yaml`): `read-features` (`booleanAsStrings` true, `emptyStringAsNull` true, `codePointLimit`) and `write-features` (`writeStyle` `BLOCK`, `indent` 2, `explicitStart`, `explicitEnd`, `minimizeQuotes` true, `literalBlockStyle`, `splitLines` true, `canonicalOutput`, `indentArrays`, `indentArraysWithIndicator`, `allowLongKeys`, `useYamlNonfiniteNotation` true). `YamlReadSettings` derives the parser settings once from it.
- **`YamlStringQuotingChecker`** decides when `YamlEncoder` must quote names or values: YAML 1.1 booleans and null words (`yes`, `no`, `on`, `off`, `y`, `n`, `null`, `true`, `false` in case variants), number-like names and values with special characters.
- **`YamlMessageHandler`** (`serde-yaml/.../body`): `@Singleton @Requires(classes = MessageBodyHandler.class)` handler for `application/yaml` and `application/x-yaml`, registered at `@Order(10)` so JSON handlers win generic negotiation; `YamlMediaTypes.isYaml(mediaType)` gates reading and writing.

## Other notes

- YAML and CBOR provide `MessageBodyHandler`s (`YamlMessageHandler`, `CborMessageHandler`), so Micronaut HTTP can use them for content negotiation.
- TOML appears in the guide's table of contents (`src/main/docs/guide/toc.yml`) but no TOML module exists in the build file list; its implementation was not determined.
- `serde-oracle-jdbc-json` is `compileOnly` on `micronaut-jackson-databind` and GraalVM native-image; the Oracle driver is `implementation`.
- The tests of `serde-jackson`, `serde-jsonp` and `test-suite-tck-jackson-databind` share the [Jackson TCK](serde-jackson-tck.md).

Related: [Serde core](serde-core.md), [Interfaces](../interfaces.md).
