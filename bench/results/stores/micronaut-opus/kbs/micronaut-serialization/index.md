---
title: Micronaut Serialization
summary: Micronaut Framework module that serializes and deserializes Java objects to JSON, BSON, CBOR, YAML, XML, properties and Protobuf using build-time introspection and generated serdes instead of reflection.
order: 0
sources:
  - README.md
  - AGENTS.md
  - settings.gradle.kts
  - gradle.properties
  - gradle/libs.versions.toml
---

# Micronaut Serialization

Micronaut Serialization (`micronaut-projects/micronaut-serialization`, Maven group `io.micronaut.serde`, version 3.2.6 at this commit) is a library module of the Micronaut Framework. It provides the `ObjectMapper` / `JsonMapper` implementation that Micronaut applications use to turn objects into JSON and other formats and back. It is the replacement for Jackson Databind: type information comes from compile-time bean introspections and annotation metadata, not runtime reflection. This keeps memory use low, startup fast and GraalVM native images simple.

Application types opt in with `@Serdeable` (or `@SerdeImport` for third-party types). The annotation processor (`serde-processor`) checks the model at compile time and translates existing Jackson, JSON-B, BSON and JAXB annotations into one internal model. For simple shapes (records, plain beans, enums) it generates dedicated serializer/deserializer classes with Micronaut Sourcegen. At run time `DefaultSerdeRegistry` (`serde-support`) resolves a generated serde, a user-defined serde bean, a built-in serde, or the introspection-driven runtime fallback. Every serde writes to an abstract `Encoder` and reads from a `Decoder`, so format modules only supply a streaming adapter: Jackson 3 JSON (the default), Jakarta JSON-P, BSON, CBOR, YAML, StAX/Woodstox XML, `.properties`, Oracle JDBC JSON and an experimental Protobuf mapper. The repository also ships Jakarta JSON-P and JSON-B providers that pass the official TCKs.

Main technologies: Java 25 toolchain, Micronaut 5.2 (`micronaut-context`, `micronaut-json-core`, `micronaut-inject` visitors), Micronaut Sourcegen 2.2, Jackson 3 (`tools.jackson.core`) streaming, Gradle with Micronaut build plugins, Groovy/Spock and JUnit 5 tests, GraalVM native-image CI.

```mermaid
flowchart LR
    devcode["Application model classes<br/>@Serdeable"]
    processor["serde-processor<br/>compile-time visitors + Sourcegen"]
    api["serde-api<br/>contracts and annotations"]
    support["serde-support<br/>DefaultSerdeRegistry + runtime serdes"]
    formats["Format modules<br/>jackson, jsonp, jsonb, bson, cbor,<br/>yaml, xml, properties, protobuf, oracle"]
    mn["Micronaut Core<br/>ApplicationContext, JsonMapper, HTTP"]
    jakarta["Jakarta JSON-P / JSON-B clients"]

    devcode -->|"compiled with"| processor
    processor -->|"generated serdes + introspections"| support
    support --> api
    formats --> support
    mn -->|"injects ObjectMapper"| formats
    jakarta -->|"ServiceLoader"| formats
```

## Pages

- [Architecture](architecture.md) — C4-style view of micronaut-serialization: the API / runtime / processor / format-module layering, how modules depend on each other, key design decisions and the directory map.
- [Interfaces](interfaces.md) — What micronaut-serialization publishes (io.micronaut.serde Maven artifacts, Java APIs, Jakarta JSON-P/JSON-B and JsonMapper SPI providers, HTTP body handlers) and what it consumes (Micronaut, Jackson 3, parser libs, config keys).
- [serde-api](components/serde-api.md) — Public contracts: Serializer/Deserializer/Serde, Encoder/Decoder, ObjectMapper, SerdeRegistry, @Serdeable/@SerdeImport/@SerdeableGenerated and micronaut.serde.* configuration.
- [serde-processor](components/serde-processor.md) — Compile-time side: SerdeAnnotationVisitor validation, Jackson/JSON-B/BSON/JAXB annotation mappers, and SerdeSourceGenVisitor, which generates Serde<Type>Serializer/Deserializer classes for simple shapes.
- [serde-support](components/serde-support.md) — Runtime core: DefaultSerdeRegistry serde lookup and caching, DefaultSerdeIntrospections, the introspection-driven ObjectSerializer/ObjectDeserializer fallback, and built-in serdes for JDK types.
- [Format modules](components/format-modules.md) — Per-format modules (Jackson JSON, JSON-P, JSON-B, BSON, CBOR, YAML, XML/StAX/Woodstox, .properties, Protobuf, Oracle JDBC JSON): their ObjectMapper beans, parsers, HTTP handlers, SPI providers and config prefixes.
- [Runtime flows](flows.md) — Sequence diagrams for compile-time serde generation, serializing an object with the JSON mapper, deserializing with generated vs runtime serdes, and static ObjectMapper.getDefault() bootstrap.
- [Development, testing and CI](development.md) — How to build and test with Gradle, the TCK/parity test-suite layout, Jakarta JSON-P/JSON-B TCK runs, benchmarks, docs, and the GitHub Actions CI and release pipeline.
- [Glossary](glossary.md) — Definitions of project-specific terms: serde, generated vs runtime serde, specific serde, SerBean/DeserBean, introspection, SerdeConfig, KeysProvider, TCK, parity suite.
