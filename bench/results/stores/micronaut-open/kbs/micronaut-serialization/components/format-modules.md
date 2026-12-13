---
title: Format modules
summary: Per-format implementations of the Encoder/Decoder/ObjectMapper abstractions - Jackson JSON, CBOR, YAML, JSON-P, JSON-B, BSON, XML, properties, protobuf, Oracle JSON - with config prefixes.
order: 40
sources:
  - serde-jackson/src/main/java/io/micronaut/serde/jackson/JacksonJsonMapper.java
  - serde-jsonb/build.gradle.kts
  - serde-jsonp/build.gradle.kts
  - serde-yaml/src/main/java/io/micronaut/serde/yaml/YamlMediaTypes.java
  - serde-jackson-cbor/src/main/java/io/micronaut/serde/cbor/CborMediaTypes.java
  - serde-properties/build.gradle.kts
---

# Format modules

Each module supplies an `Encoder`/`Decoder` pair over a format library and (usually) an `ObjectMapper`. All reuse `serde-api` and `serde-support`.

| Module (artifact `micronaut-serde-…`) | Package | Key classes | Backing library | Config prefix |
|---|---|---|---|---|
| `jackson` | `io.micronaut.serde.jackson` | `JacksonJsonMapper` (`@Singleton @Primary`), `JacksonEncoder`, `JacksonDecoder`, `JacksonKeysProvider` | Jackson core + annotations (no databind) | `micronaut.serde.jackson` |
| `jackson-cbor` | `io.micronaut.serde.cbor` | `CborObjectMapper`, `CborMessageHandler`, `CborMediaTypes` (`application/cbor`) | `jackson-dataformat-cbor` | `micronaut.serde.cbor` |
| `yaml` | `io.micronaut.serde.yaml` | `YamlObjectMapper`, `YamlEncoder/Decoder`, `YamlMessageHandler`, `YamlMediaTypes` (`application/yaml`, `application/x-yaml`) | SnakeYAML Engine | `micronaut.serde.format.yaml` |
| `jsonp` | `io.micronaut.serde.json.stream` | `JsonStreamMapper`, `JsonParserDecoder`, `JsonStreamEncoder`, GraalVM `JsonpFeature` | Jakarta JSON-P API + Eclipse Parsson | – |
| `jsonp-impl` | `io.micronaut.serde.jsonp` | `MicronautJsonProvider`, `Patch`, `MergePatch`, `PatchBuilder` | Jakarta JSON-P API | – |
| `jsonb` | `io.micronaut.serde.jsonb` | `MicronautJsonbProvider`, `JsonbFactory`, `JsonbConfiguration`, runtime introspection and adapter bridges | Jakarta JSON-B API | `micronaut.serde.jsonb` |
| `bson` | `io.micronaut.serde.bson` | `BsonJsonMapper`, `BsonBinaryMapper`, `BsonReaderDecoder`, `BsonWriterEncoder`, custom serdes | `org.mongodb` bson | – |
| `stax-xml` / `woodstox-xml` | `io.micronaut.serde.xml` | `XmlObjectMapper`, `XmlStaxEncoder/Decoder`, `XmlSerdeConfiguration` (woodstox just adds the Woodstox implementation) | StAX | `micronaut.serde.format.xml` |
| `properties` | `io.micronaut.serde.properties` | `PropertiesMapper`, `PropertiesWriter`, `PropertiesTreeAdapter` | uses `serde-jsonp` internally | `micronaut.serde.format.properties` |
| `protobuf` | `io.micronaut.serde.protobuf` | `ProtobufMapper`, `ProtobufEncoder/Decoder`, `ProtoSchema`, annotations `@ProtoField`, `@ProtoType` | own wire implementation (`protobuf/wire`) | – |
| `oracle-jdbc-json` | `io.micronaut.serde.oracle.jdbc.json` | `OracleJdbcJsonTextObjectMapper`, `OracleJdbcJsonBinaryObjectMapper`, Oracle date/time serdes | Oracle JDBC driver JSON | – |

Notes:

- The JSON-B module bridges Jakarta JSON-B/JSON-P to the serde runtime and has runtime-introspection classes (`JsonbRuntimeBeanIntrospection`, `JsonbReflectionUtil`) for types not processed at build time. The README states that JSON-P 2.1 and JSON-B 3.0 TCKs are run by CI (`json-tck.yml`).
- YAML and CBOR provide `MessageBodyHandler`s (`YamlMessageHandler`, `CborMessageHandler`), so Micronaut HTTP can use them for content negotiation (YAML guarded by `@Requires(classes = MessageBodyHandler.class)`).
- TOML appears in the guide's table of contents (`src/main/docs/guide/toc.yml`) but no TOML module exists in the build file list; its implementation was not determined.
- `serde-oracle-jdbc-json` is `compileOnly` on `micronaut-jackson-databind` and GraalVM native-image; the Oracle driver is `implementation`.

Related: [Serde core](serde-core.md), [Interfaces](../interfaces.md).
