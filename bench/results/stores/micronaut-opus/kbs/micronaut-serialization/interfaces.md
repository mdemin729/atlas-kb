---
title: Interfaces
summary: What micronaut-serialization publishes (io.micronaut.serde Maven artifacts, Java APIs, Jakarta JSON-P/JSON-B and JsonMapper SPI providers, HTTP body handlers) and what it consumes (Micronaut, Jackson 3, parser libs, config keys).
order: 20
sources:
  - settings.gradle.kts
  - gradle.properties
  - gradle/libs.versions.toml
  - serde-api/build.gradle.kts
  - serde-support/build.gradle.kts
  - serde-processor/build.gradle.kts
  - serde-jackson/build.gradle.kts
  - serde-jsonp/build.gradle.kts
  - serde-jsonp-impl/build.gradle.kts
  - serde-jsonb/build.gradle.kts
  - serde-bson/build.gradle.kts
  - serde-jackson-cbor/build.gradle.kts
  - serde-yaml/build.gradle.kts
  - serde-stax-xml/build.gradle.kts
  - serde-woodstox-xml/build.gradle.kts
  - serde-oracle-jdbc-json/build.gradle.kts
  - serde-api/src/main/resources/META-INF/services/io.micronaut.json.JsonMapperSupplier
  - serde-jsonp-impl/src/main/resources/META-INF/services/jakarta.json.spi.JsonProvider
  - serde-jsonb/src/main/resources/META-INF/services/jakarta.json.bind.spi.JsonbProvider
provides:
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-api"
    note: Core contracts, annotations and configuration
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-support"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-processor"
    note: Annotation processor generating serdes at compile time
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson"
    note: Default JSON ObjectMapper on Jackson 3 streaming
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jsonp"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jsonp-impl"
    note: Jakarta JSON-P provider
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jsonb"
    note: Jakarta JSON-B provider
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-bson"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson-cbor"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-yaml"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-stax-xml"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-woodstox-xml"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-properties"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-protobuf"
    note: Experimental
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-oracle-jdbc-json"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-tck-tests"
    note: Shared JUnit TCK classes
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-bom"
  - kind: other
    name: "jakarta.json.spi.JsonProvider"
    note: ServiceLoader provider io.micronaut.serde.jsonp.MicronautJsonProvider
  - kind: other
    name: "jakarta.json.bind.spi.JsonbProvider"
    note: ServiceLoader provider io.micronaut.serde.jsonb.MicronautJsonbReflectionProvider
  - kind: other
    name: "io.micronaut.json.JsonMapperSupplier"
    note: ServiceLoader provider io.micronaut.serde.SerdeJsonMapperSupplier
consumes:
  - kind: package
    name: "io.micronaut:micronaut-context"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.micronaut:micronaut-jackson-core"
  - kind: package
    name: "io.micronaut:micronaut-http"
    note: Used by CBOR and YAML body handlers; transitive, not declared directly
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
    note: compileOnly for the annotation processor
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: Optional, compileOnly in serde-support
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-annotations"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-model"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-java"
  - kind: package
    name: "com.fasterxml.jackson.core:jackson-annotations"
  - kind: package
    name: "tools.jackson.dataformat:jackson-dataformat-cbor"
  - kind: package
    name: "jakarta.json:jakarta.json-api"
  - kind: package
    name: "jakarta.json.bind:jakarta.json.bind-api"
  - kind: package
    name: "org.eclipse.parsson:parsson"
  - kind: package
    name: "org.mongodb:bson"
  - kind: package
    name: "org.snakeyaml:snakeyaml-engine"
  - kind: package
    name: "com.fasterxml.woodstox:woodstox-core"
  - kind: package
    name: "com.oracle.database.jdbc:ojdbc8"
---

# Interfaces

Micronaut Serialization is a library: it exposes no network endpoints, topics or data stores of its own. Its boundary consists of the Maven artifacts it publishes, the Java APIs and SPI providers inside them, the HTTP media types its body handlers register in a host application, and the configuration keys it reads.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.serde:micronaut-serde-api` | Core API (`Serializer`, `Deserializer`, `Serde`, `Encoder`, `Decoder`, `ObjectMapper`, `SerdeRegistry`, `@Serdeable`, `@SerdeImport`, `@SerdeableGenerated`, config interfaces) | `serde-api/build.gradle.kts`, `gradle.properties` (`projectGroup=io.micronaut.serde`) |
| package | `io.micronaut.serde:micronaut-serde-support` | Runtime registry and built-in/runtime serdes | `serde-support/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-processor` | Annotation processor (visitors, annotation mappers, source generation) | `serde-processor/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-jackson` | `@Primary` JSON `ObjectMapper` (`JacksonJsonMapper`) | `serde-jackson/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-jsonp` | `JsonStreamMapper` over Jakarta JSON-P | `serde-jsonp/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-jsonp-impl` | Jakarta JSON-P provider `MicronautJsonProvider` | `serde-jsonp-impl/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-jsonb` | Jakarta JSON-B provider and `Jsonb` bean | `serde-jsonb/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-bson` | `BsonJsonMapper`, `BsonBinaryMapper` | `serde-bson/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-jackson-cbor` | `CborObjectMapper`, `CborMessageHandler` | `serde-jackson-cbor/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-yaml` | `YamlObjectMapper`, `YamlMessageHandler` | `serde-yaml/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-stax-xml` | `XmlObjectMapper` | `serde-stax-xml/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-woodstox-xml` | StAX XML with Woodstox runtime | `serde-woodstox-xml/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-properties` | `PropertiesMapper` | `serde-properties/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-protobuf` | `ProtobufMapper` (experimental) | `serde-protobuf/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-oracle-jdbc-json` | Oracle JDBC JSON (OSON) mappers | `serde-oracle-jdbc-json/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-tck-tests` | Shared JUnit TCK classes (published through the `serde-module` convention; binary compatibility disabled) | `serde-tck-tests/build.gradle.kts` |
| package | `io.micronaut.serde:micronaut-serde-bom` | BOM for all modules | `serde-bom/build.gradle.kts` |
| other (SPI) | `jakarta.json.spi.JsonProvider` | `io.micronaut.serde.jsonp.MicronautJsonProvider` | `serde-jsonp-impl/src/main/resources/META-INF/services/jakarta.json.spi.JsonProvider` |
| other (SPI) | `jakarta.json.bind.spi.JsonbProvider` | `io.micronaut.serde.jsonb.MicronautJsonbReflectionProvider` | `serde-jsonb/src/main/resources/META-INF/services/jakarta.json.bind.spi.JsonbProvider` |
| other (SPI) | `io.micronaut.json.JsonMapperSupplier` | `io.micronaut.serde.SerdeJsonMapperSupplier` returns `ObjectMapper.getDefault()` | `serde-api/src/main/resources/META-INF/services/io.micronaut.json.JsonMapperSupplier` |
| other (SPI) | `io.micronaut.serde.KeysProvider` | Implemented by Jackson, BSON, XML and Protobuf modules | `serde-*/src/main/resources/META-INF/services/io.micronaut.serde.KeysProvider` |
| other (SPI) | `io.micronaut.inject.visitor.TypeElementVisitor`, `AnnotationMapper`, `AnnotationTransformer`, `AnnotationRemapper` | Compile-time extensions loaded by the Micronaut compiler | `serde-processor/src/main/resources/META-INF/services/` |
| Java bean | `io.micronaut.serde.ObjectMapper` / `io.micronaut.json.JsonMapper` | One bean per format module; see precedence table in [Architecture](architecture.md) | format module mapper classes |
| Java bean | `jakarta.json.bind.Jsonb`, `jakarta.json.bind.JsonbConfig` | Created by `JsonbFactory` | `serde-jsonb/src/main/java/io/micronaut/serde/jsonb/JsonbFactory.java` |
| Java bean | `io.micronaut.json.JsonConfiguration` | `SerdeJsonConfiguration` (`@Secondary`) | `serde-support/src/main/java/io/micronaut/serde/support/config/SerdeJsonConfiguration.java` |
| HTTP media type | `application/cbor` | Body reader/writer `CborMessageHandler` registered in the host app | `serde-jackson-cbor/src/main/java/io/micronaut/serde/cbor/CborMediaTypes.java` |
| HTTP media type | `application/yaml`, `application/x-yaml` | Body reader/writer `YamlMessageHandler` | `serde-yaml/src/main/java/io/micronaut/serde/yaml/YamlMediaTypes.java` |
| Bean qualifier | `@Named("yaml")`, `@Named("xml")`, `@Named("properties")` | Named non-default `ObjectMapper` beans | `YamlObjectMapper.java:72`, `XmlObjectMapper.java:62`, `PropertiesMapper.java:68` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-context` | DI container, `@ConfigurationProperties`, bean definitions | `serde-api/build.gradle.kts` |
| package | `io.micronaut:micronaut-json-core` | `JsonMapper`, `JsonNode`, `JsonStreamConfig` | `serde-api/build.gradle.kts` |
| package | `io.micronaut:micronaut-jackson-core` | Jackson 3 streaming bridge (`JacksonCoreParserFactory`, `JsonNodeTreeCodec`) | `serde-jackson/build.gradle.kts`, `serde-jsonp-impl/build.gradle.kts` |
| package | `io.micronaut:micronaut-http` | `MediaType`, `MessageBodyHandler` for CBOR/YAML handlers; arrives transitively (not declared in those module builds) | `serde-jackson-cbor/src/main/java/io/micronaut/serde/cbor/body/CborMessageHandler.java` |
| package | `io.micronaut:micronaut-core-processor` | Compile-time AST APIs (`compileOnly`) | `serde-processor/build.gradle.kts` |
| package | `io.micronaut:micronaut-management` | Optional health serdes (`compileOnly`) | `serde-support/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-annotations` | `api` of serde-api; retained generated-code marker | `serde-api/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-model`, `-generator`, `-generator-java` | Code generation in the processor | `serde-processor/build.gradle.kts` |
| package | `com.fasterxml.jackson.core:jackson-annotations` | `api` of serde-jackson (Jackson annotations recognised on models) | `serde-jackson/build.gradle.kts` (`mn.jackson.annotations`) |
| package | `tools.jackson.dataformat:jackson-dataformat-cbor` | CBOR streaming, databind excluded | `serde-jackson-cbor/build.gradle.kts`, `gradle/libs.versions.toml` |
| package | `jakarta.json:jakarta.json-api` | JSON-P API | `serde-jsonp/build.gradle.kts` |
| package | `jakarta.json.bind:jakarta.json.bind-api` | JSON-B API | `serde-jsonb/build.gradle.kts` |
| package | `org.eclipse.parsson:parsson` | JSON-P implementation for `serde-jsonp` | `serde-jsonp/build.gradle.kts` |
| package | `org.mongodb:bson` | BSON reader/writer, codecs | `serde-bson/build.gradle.kts` |
| package | `org.snakeyaml:snakeyaml-engine` | YAML event parser/emitter | `serde-yaml/build.gradle.kts` |
| package | `com.fasterxml.woodstox:woodstox-core` | StAX implementation (runtimeOnly) | `serde-woodstox-xml/build.gradle.kts` |
| package | `com.oracle.database.jdbc:ojdbc8` | `oracle.sql.json` parser/generator | `serde-oracle-jdbc-json/build.gradle.kts` |
| config | `micronaut.serde.*` | Core serde config | `serde-api/src/main/java/io/micronaut/serde/config/SerdeConfiguration.java:35` |
| config | `micronaut.serde.serialization.*`, `micronaut.serde.deserialization.*` | Direction-specific config | `SerializationConfiguration.java:32`, `DeserializationConfiguration.java:29` |
| config | `micronaut.serde.jackson.*` | Jackson factory/read/write features | `serde-jackson/src/main/java/io/micronaut/serde/jackson/SerdeJacksonConfiguration.java:42` |
| config | `micronaut.serde.jsonb.reflection`, `micronaut.serde.jsonb.additional-packages` | JSON-B reflection fallback | `serde-jsonb/src/main/java/io/micronaut/serde/jsonb/JsonbConfiguration.java:33-47` |
| config | `micronaut.serde.cbor.*` | CBOR settings | `serde-jackson-cbor/src/main/java/io/micronaut/serde/cbor/SerdeCborConfiguration.java:40` |
| config | `micronaut.serde.format.yaml.*` (incl. `read-features`, `write-features`) | YAML settings | `serde-yaml/src/main/java/io/micronaut/serde/yaml/SerdeYamlConfiguration.java:32` |
| config | `micronaut.serde.format.xml.*` | XML settings | `serde-stax-xml/src/main/java/io/micronaut/serde/xml/XmlSerdeConfiguration.java:36` |
| config | `micronaut.serde.format.properties.*` | `.properties` settings | `serde-properties/src/main/java/io/micronaut/serde/properties/SerdePropertiesConfiguration.java:35` |
| config | `jackson.json-view.enabled` | Also enables JSON views | `serde-api/src/main/java/io/micronaut/serde/config/DefaultSerdeConfiguration.java:75` |
| optional bean | `org.bson.codecs.configuration.CodecRegistry` | Used for `BsonDocument` decoding if present | `serde-bson/src/main/java/io/micronaut/serde/bson/custom/CustomBsonSerdes.java:47` |
| optional bean | `JsonbAdapter`, `JsonbSerializer`, `JsonbDeserializer`, `PropertyVisibilityStrategy` | Collected into the default `JsonbConfig` | `serde-jsonb/src/main/java/io/micronaut/serde/jsonb/JsonbFactory.java:52` |

Not consumed: no databases, message brokers or remote services. Test-only dependencies (Jackson Databind, AWS Lambda events, MicroStream, `protobuf-java`, Jakarta TCKs, `jaxb-runtime`, Weld) are intentionally excluded from the lists above.
