---
title: Format modules
summary: Per-format modules (Jackson JSON, JSON-P, JSON-B, BSON, CBOR, YAML, XML/StAX/Woodstox, .properties, Protobuf, Oracle JDBC JSON) - their ObjectMapper beans, parsers, HTTP handlers, SPI providers and config prefixes.
order: 60
sources:
  - serde-jackson/build.gradle.kts
  - serde-jackson/src/main/java/io/micronaut/serde/jackson/JacksonJsonMapper.java
  - serde-jsonp/build.gradle.kts
  - serde-jsonp-impl/build.gradle.kts
  - serde-jsonp-impl/src/main/java/io/micronaut/serde/jsonp/MicronautJsonProvider.java
  - serde-jsonb/build.gradle.kts
  - serde-jsonb/src/main/java/io/micronaut/serde/jsonb/JsonbFactory.java
  - serde-jsonb/src/main/java/io/micronaut/serde/jsonb/JsonbConfiguration.java
  - serde-jsonb/src/main/java/io/micronaut/serde/jsonb/MicronautJsonbProvider.java
  - serde-bson/build.gradle.kts
  - serde-bson/src/main/java/io/micronaut/serde/bson/custom/CustomBsonSerdes.java
  - serde-jackson-cbor/build.gradle.kts
  - serde-jackson-cbor/src/main/java/io/micronaut/serde/cbor/body/CborMessageHandler.java
  - serde-yaml/build.gradle.kts
  - serde-yaml/src/main/java/io/micronaut/serde/yaml/YamlMediaTypes.java
  - serde-stax-xml/src/main/java/io/micronaut/serde/xml/XmlObjectMapper.java
  - serde-woodstox-xml/build.gradle.kts
  - serde-properties/src/main/java/io/micronaut/serde/properties/PropertiesMapper.java
  - serde-protobuf/src/main/java/io/micronaut/serde/protobuf/ProtobufMapper.java
  - serde-oracle-jdbc-json/src/main/java/io/micronaut/serde/oracle/jdbc/json/AbstractOracleJdbcJsonObjectMapper.java
---

# Format modules

Every format module follows the same pattern: an `Encoder` / `Decoder` pair over a concrete streaming parser, an `ObjectMapper` bean that creates one encoder/decoder context per document, and (optionally) a `KeysProvider` registered in `META-INF/services/io.micronaut.serde.KeysProvider`. Serdes — generated or runtime — are format-neutral, so the same model classes work with every module. All modules except `serde-jsonp-impl` depend on `serde-api` (`api`) and `serde-support` (`implementation`).

## Overview

| Module (artifact `io.micronaut.serde:micronaut-serde-*`) | ObjectMapper bean | Wire library | Extras | Config prefix |
|---|---|---|---|---|
| `serde-jackson` | `JacksonJsonMapper` (`@Primary`) implementing `JacksonObjectMapper` | `tools.jackson.core` streaming via `micronaut-jackson-core` | `JacksonKeysProvider` | `micronaut.serde.jackson` |
| `serde-jsonp` | `JsonStreamMapper` | `jakarta.json` API + Eclipse Parsson | GraalVM `JsonpFeature` | — |
| `serde-jsonp-impl` | — | Jackson core | Jakarta `JsonProvider` = `MicronautJsonProvider` | — |
| `serde-jsonb` | — (exposes `Jsonb` bean) | uses `serde-jackson` + `serde-jsonp-impl` | Jakarta `JsonbProvider` = `MicronautJsonbReflectionProvider` | `micronaut.serde.jsonb` |
| `serde-bson` | `BsonJsonMapper` (`@Order(100)`), `BsonBinaryMapper` (`@Order(200)`) | `org.mongodb:bson` | Codec-backed serdes for `ObjectId`, `Decimal128`, `BsonDocument`, ... | — |
| `serde-jackson-cbor` | `CborObjectMapper` (`@Order(150)`) | `tools.jackson.dataformat:jackson-dataformat-cbor` (databind excluded) | `CborMessageHandler` for `application/cbor` | `micronaut.serde.cbor` |
| `serde-yaml` | `YamlObjectMapper` (`@Named("yaml") @Secondary`) | `org.snakeyaml:snakeyaml-engine` | `YamlMessageHandler` for `application/yaml`, `application/x-yaml` | `micronaut.serde.format.yaml` |
| `serde-stax-xml` | `XmlObjectMapper` (`@Named("xml")`) | JDK StAX (`javax.xml.stream`) | `XmlKeysProvider`, JAXB/Jackson-XML annotation support via processor | `micronaut.serde.format.xml` |
| `serde-woodstox-xml` | (reuses `XmlObjectMapper`) | `com.fasterxml.woodstox:woodstox-core` at runtime | — | — |
| `serde-properties` | `PropertiesMapper` (`@Named("properties") @Secondary`) | own writer over a `JsonNode` tree; depends on `serde-jsonp` | — | `micronaut.serde.format.properties` |
| `serde-protobuf` | `ProtobufMapper` (`@Experimental`, `@Bean(typed = ProtobufMapper.class)`) | own wire codec (`wire.ProtoInput` / `ProtoOutput`) | `@ProtoField`, `@ProtoType` annotations | — |
| `serde-oracle-jdbc-json` | `OracleJdbcJsonTextObjectMapper` (`@Order(199)`), `OracleJdbcJsonBinaryObjectMapper` (`@Order(200)`) | `com.oracle.database.jdbc:ojdbc8` (`oracle.sql.json`) | OSON temporal / binary serdes | — |

## serde-jackson (default JSON)

`JacksonJsonMapper` (`serde-jackson/src/main/java/io/micronaut/serde/jackson/JacksonJsonMapper.java:84`) is the `@Primary` `ObjectMapper` and therefore Micronaut's `JsonMapper` when the module is present.

- Builds a `tools.jackson.core.json.JsonFactory` with a thread-local recycler pool, applying factory/read/write feature maps from `SerdeJacksonConfiguration` (line 219).
- `writeValue` / `readValue` open an `EncoderContext` / `DecoderContext` per document (try-with-resources), look up the serde via the context, `createSpecific`, then stream through `JacksonEncoder` / `JacksonDecoder` (lines 250-281).
- `createSpecific(Argument)` returns a mapper pre-bound to one type's serializer and deserializer, used by Micronaut HTTP for repeated body types (line 157).
- `writeValueAsBytes` keeps an adaptive first-block size hint (capped at 128 KiB) to avoid buffer growth for steady payload sizes (lines 357-407).
- Parse errors are rethrown as `io.micronaut.json.JsonSyntaxException`.
- `cloneWithConfiguration(SerdeJacksonConfiguration)` derives a mapper with different Jackson features.

The module's tests run against the TCKs and many third-party models (AWS Lambda events, MicroStream, discovery client) to check compatibility (`serde-jackson/build.gradle.kts`).

## serde-jsonp / serde-jsonp-impl / serde-jsonb

- **`serde-jsonp`** — `JsonStreamMapper` encodes/decodes via the Jakarta JSON-P streaming API (`JsonParserDecoder`, `JsonStreamEncoder`) with Parsson as the implementation. Excludes `micronaut-jackson-databind` and `micronaut-jackson-core` from all configurations.
- **`serde-jsonp-impl`** — a Micronaut-native Jakarta JSON-P provider, `MicronautJsonProvider extends jakarta.json.spi.JsonProvider` (`MicronautJsonProvider.java:72`), implemented on Jackson core, including JSON Pointer, Patch and Merge Patch. Registered in `META-INF/services/jakarta.json.spi.JsonProvider`. A verification task `assertNoParssonDependency` ensures it never pulls in Parsson.
- **`serde-jsonb`** — a Jakarta JSON-B 3.0 provider on top of Micronaut Serialization.
  - Standalone (ServiceLoader) use: `META-INF/services/jakarta.json.bind.spi.JsonbProvider` names `MicronautJsonbReflectionProvider`, a subclass of `MicronautJsonbProvider` that can fall back to reflection for un-annotated classes.
  - In a Micronaut context, `JsonbFactory` (`JsonbFactory.java:44`) creates a `JsonbConfig` from `JsonbAdapter` / `JsonbSerializer` / `JsonbDeserializer` / `PropertyVisibilityStrategy` beans and a `Jsonb` bean backed by the context's `ObjectMapper`. Reflection is controlled by `micronaut.serde.jsonb.reflection` = `OFF` (default) / `AUTO` / `ON`; a config that requires reflection while `OFF` throws `JsonbException` (line 108). `micronaut.serde.jsonb.additional-packages` adds reduced-context package prefixes.
  - `assertNoYassonDependency` verifies Eclipse Yasson is never resolved.
  - Both providers are validated with the official Jakarta TCKs (see [Development](../development.md)).

## serde-bson

`AbstractBsonMapper` with `BsonJsonMapper` (BSON's JSON flavour, `@BootstrapContextCompatible`) and `BsonBinaryMapper` (binary BSON); `BsonReaderDecoder` / `BsonWriterEncoder` adapt `org.bson.BsonReader` / `BsonWriter`. `CustomBsonSerdes` (`serde-bson/src/main/java/io/micronaut/serde/bson/custom/CustomBsonSerdes.java:42`) exposes BSON codec-backed serdes for `BsonDocument` (using an optional `CodecRegistry` bean), `ObjectId`, `Decimal128`, `BsonRegularExpression`, `BsonBinary`, `BsonDbPointer`, `BsonTimestamp`. BSON annotations (`@BsonId`, `@BsonProperty`, `@BsonDiscriminator`, ...) are translated by the processor. Which downstream projects consume this module is not determined from this repository.

## serde-jackson-cbor

`CborObjectMapper` uses the streaming CBOR factory only; `jackson-databind` is explicitly excluded (`serde-jackson-cbor/build.gradle.kts`). It reuses the Jackson encoder/decoder bridge from `serde-jackson`. `CborMessageHandler` (`@Order(10)`, `MessageBodyHandler` + `ResponseBodyWriter`) produces and consumes `application/cbor` (`CborMediaTypes.APPLICATION_CBOR`), so Micronaut HTTP servers/clients can exchange CBOR bodies without Jackson Databind.

## serde-yaml

`YamlObjectMapper` (named `yaml`, `@Secondary` so it never becomes the default JSON mapper) parses with `snakeyaml-engine` events (`YamlDecoder`, `YAMLAnchorReplayingParser` for anchors/aliases) and emits with `YamlEncoder`. `YamlMessageHandler` (`@Requires(classes = MessageBodyHandler.class)`) produces/consumes `application/yaml` (RFC 9512) and the legacy `application/x-yaml` (`YamlMediaTypes.java:35-45`). `SerdeYamlConfiguration` (`micronaut.serde.format.yaml`) has nested `read-features` and `write-features` groups.

## serde-stax-xml and serde-woodstox-xml

`XmlObjectMapper` (named `xml`) uses `XMLInputFactory` / `XMLStreamWriter` through `XmlStaxDecoder` / `XmlStaxEncoder`; `XmlEncoder` / `XmlDecoder` in `serde-api` add attribute/text/namespace operations. It honours a maximum input size and an "empty element as null" setting from `XmlSerdeConfiguration` (`micronaut.serde.format.xml`). JAXB annotations (`@XmlRootElement`, `@XmlElement`, `@XmlAttribute`, `@XmlValue`, `@XmlID`, ...) and Jackson XML annotations are mapped at compile time. `serde-woodstox-xml` just adds `woodstox-core` as the runtime StAX implementation on top of `serde-stax-xml`.

## serde-properties

`PropertiesMapper` (named `properties`) converts between Java `.properties` documents and Micronaut's `JsonNode` tree, flattening object paths and array indexes into keys; bracketed indexes are the default, configurable through `SerdePropertiesConfiguration` (`PropertiesMapper.java:46-63`).

## serde-protobuf (experimental, 3.2)

`ProtobufMapper` reads and writes the Protocol Buffers binary wire format with its own codec — `protobuf-java` is only a test dependency used to cross-check output. The format is not self-describing, so reading into `JsonNode` or `Object` is unsupported; properties need `@ProtoField` numbers. The bean is exposed only as `ProtobufMapper` so it can never be picked as the application JSON mapper (`ProtobufMapper.java:43-59`). Binary compatibility checks are disabled for this module.

## serde-oracle-jdbc-json

Mappers over `oracle.sql.json.OracleJsonParser` / `OracleJsonGenerator` (OSON) for text and binary JSON (`AbstractOracleJdbcJsonObjectMapper.java:58`). The `serde` sub-package adds serdes mapping Oracle JSON temporal types (`OracleJsonLocaleDateSerde`, `OracleJsonOffsetDateTimeSerde`, `OracleJsonDurationSerde`, ...) and binary values. It excludes Micronaut's Jackson modules from its classpath.
