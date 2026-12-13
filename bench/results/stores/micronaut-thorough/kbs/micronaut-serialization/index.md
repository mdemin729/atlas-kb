---
title: Micronaut Serialization
summary: Micronaut library suite that generates JSON/CBOR/YAML/BSON/XML and other serializers and deserializers at compile time, without runtime reflection.
order: 0
sources:
  - README.md
  - AGENTS.md
  - gradle.properties
---

# Micronaut Serialization

Micronaut Serialization (`io.micronaut.serde`, version 3.2.6) lets Micronaut applications serialize and deserialize types annotated with `@Serdeable` using information computed at build time, instead of runtime reflection. It is a Gradle multi-module library, not an application.

An annotation processor (`serde-processor`) maps Jackson, JSON-B, BSON and XML annotations onto one model (`@SerdeConfig`) and generates serializer/deserializer classes with Micronaut Sourcegen. At run time, `serde-support` resolves serdes through `DefaultSerdeRegistry`, and a per-format module supplies the `Encoder`/`Decoder` and an `ObjectMapper`. It replaces Jackson Databind as the `JsonMapper`, which also suits GraalVM native images.

Main technologies: Java 25 (CI), Gradle with `buildSrc` convention plugins, Micronaut Core and Sourcegen, Jackson streaming, Jakarta JSON-P/JSON-B, SnakeYAML Engine, BSON, StAX.

```mermaid
flowchart LR
    app["Micronaut application"] --> api["serde-api"]
    proc["serde-processor"] -->|"generates serdes for"| app
    api --> support["serde-support"]
    support --> fmt["format modules<br/>(jackson, cbor, yaml, jsonp, jsonb, bson, xml, ...)"]
    fmt --> libs["Jackson, Parsson, SnakeYAML, BSON"]
```

## Pages

- [Architecture](architecture.md) - context, module graph, design decisions, directory layout.
- [Interfaces](interfaces.md) - published Maven artifacts, public APIs, config prefixes, consumed libraries.
- [Serde core](components/serde-core.md) - `serde-api` contracts and `serde-support` registry and built-in serdes.
- [Annotation processor](components/serde-processor.md) - annotation mapping and Sourcegen-based serde generation.
- [Format modules](components/format-modules.md) - each format module, its classes, backing library and config prefix.
- [Jackson TCK](components/serde-jackson-tck.md) - shared Jackson-annotation fixtures and Spock specs run against serde and Jackson Databind.
- [Kotlin KSP example](components/example-kotlin-ksp.md) - runnable Kotlin/KSP example; Kotlin types use runtime serdes.
- [Flows](flows.md) - compile-time generation and runtime serialization, serde lookup precedence.
- [Development](development.md) - build, test, docs, CI and release.
- [Glossary](glossary.md) - project-specific terms.
