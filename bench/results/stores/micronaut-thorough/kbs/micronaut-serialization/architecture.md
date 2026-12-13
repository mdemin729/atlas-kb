---
title: Architecture
summary: Context, module graph, design decisions and directory-to-module mapping of the Micronaut Serialization multi-module Gradle build.
order: 10
sources:
  - AGENTS.md
  - gradle.properties
  - serde-api/build.gradle.kts
  - serde-support/build.gradle.kts
  - serde-jackson/build.gradle.kts
  - serde-processor/build.gradle.kts
  - serde-jsonb/build.gradle.kts
  - buildSrc/src/main/groovy/io.micronaut.build.internal.serde-module.gradle
---

# Architecture

Micronaut Serialization (`projectGroup=io.micronaut.serde`, version 3.2.6 in `gradle.properties`) is a **library suite**, not an application. The root project only coordinates the build, docs, examples and publishing (`AGENTS.md`). Its core idea: serializers and deserializers are computed at **compile time** from Micronaut bean introspections, so no runtime reflection is needed (friendly to GraalVM native images).

## Context view

```mermaid
flowchart LR
    app["Micronaut application<br/>(user code with @Serdeable types)"]
    subgraph serde["micronaut-serialization"]
        mods["micronaut-serde-* modules"]
    end
    core["Micronaut Core<br/>(context, json-core, inject-java, http)"]
    sourcegen["Micronaut Sourcegen<br/>(model, generator, annotations)"]
    libs["Format libraries<br/>(Jackson core/cbor, Parsson, BSON, SnakeYAML Engine, Oracle JDBC)"]
    app -->|"depends on / annotation processing"| mods
    mods -->|"implements JsonMapper, ObjectMapper"| core
    mods -->|"generates serde classes"| sourcegen
    mods -->|"streaming read/write"| libs
```

Users are Micronaut application authors who annotate types with `@Serdeable` (`serde-api/src/main/java/io/micronaut/serde/annotation/Serdeable.java`) and get a `io.micronaut.serde.ObjectMapper` bean. Micronaut HTTP uses that mapper for message bodies.

## Module graph

```mermaid
flowchart TD
    processor["serde-processor<br/>(annotation processor)"]
    api["serde-api"]
    support["serde-support"]
    jackson["serde-jackson"]
    jsonp["serde-jsonp"]
    jsonpimpl["serde-jsonp-impl"]
    jsonb["serde-jsonb"]
    cbor["serde-jackson-cbor"]
    yaml["serde-yaml"]
    others["serde-bson, serde-stax-xml,<br/>serde-woodstox-xml, serde-properties,<br/>serde-protobuf, serde-oracle-jdbc-json"]
    processor --> api
    support --> api
    jackson --> api
    jackson --> support
    jsonp --> support
    jsonb --> jackson
    jsonb --> jsonpimpl
    jsonb --> support
    cbor --> jackson
    yaml --> support
    others --> support
    others --> api
```

Dependencies are taken from each module's `build.gradle.kts`. Notes:

- `serde-api` depends on `micronaut-context`, `micronaut-json-core` and Sourcegen annotations only.
- `serde-support` holds the default registry and runtime (reflection-free) serdes; format modules use it via `implementation`.
- `serde-jackson` is the default JSON implementation (Jackson **streaming** core only, no databind). Its test classpath substitutes `io.micronaut:micronaut-jackson-databind` with itself (`serde-jackson/build.gradle.kts`, `serde-support/build.gradle.kts`).
- `serde-properties` also uses `serde-jsonp` as `implementation`; `serde-woodstox-xml` just adds Woodstox on top of `serde-stax-xml`.
- Every module that needs generated serdes runs `serde-processor` as an annotation processor.
- `serde-bom` publishes a BOM; `*-tck` and `test-suite-*` modules are test-only.

## Key design decisions

| Decision | Reason / evidence |
|---|---|
| Build-time serde generation via `TypeElementVisitor`s and Sourcegen | Avoids reflection; `AGENTS.md` forbids reflection-based behaviour. `serde-processor/.../SerdeAnnotationVisitor.java:80`, `sourcegen/SerdeSourceGenVisitor.java:56` |
| Format-neutral `Encoder`/`Decoder` abstraction | Same `Serializer`/`Deserializer` code works for JSON, CBOR, YAML, BSON, XML, protobuf, properties. `serde-api/.../Encoder.java`, `Decoder.java` |
| Foreign annotations mapped to a single `@SerdeConfig` model | Jackson, JSON-B, BSON, JAXB/Jackson-XML annotations are translated by annotation mappers/transformers in `serde-processor/.../jackson`, `jsonb`, `bson`, `xml` |
| Hot-path discipline | Config, property arguments and child serdes are computed once at serde creation and stored in final fields (`serde-processor/AGENTS.md`) |
| Generated serde falls back to runtime serde | Generated and runtime behaviour must align; tests compare both plus Jackson Databind |
| Exact-type resolution for generated serdes | `DefaultSerdeRegistry` does not pick a generated serde for a supertype/subtype via variance (comments in `serde-support/.../DefaultSerdeRegistry.java`) |
| Convention plugins in `buildSrc` | Shared build logic (`io.micronaut.build.internal.serde-module` etc.), NullAway, JSpecify `@NullMarked` packages |

## Directory layout

| Path | Role |
|---|---|
| `serde-api/` | Public API: `Serde`, `Encoder`, `Decoder`, `ObjectMapper`, `@Serdeable`, config, naming strategies |
| `serde-support/` | Default `SerdeRegistry`, built-in serdes/deserializers, stream decoder base classes |
| `serde-processor/` | Compile-time processor |
| `serde-jackson/`, `serde-jackson-cbor/`, `serde-yaml/`, `serde-jsonp/`, `serde-jsonp-impl/`, `serde-jsonb/`, `serde-bson/`, `serde-stax-xml/`, `serde-woodstox-xml/`, `serde-properties/`, `serde-protobuf/`, `serde-oracle-jdbc-json/` | Format / spec modules; see [Format modules](components/format-modules.md) |
| `serde-bom/` | Bill of materials |
| `serde-tck*/`, `serde-*-tck/`, `test-suite-*/` | Shared TCK and test suites run against serde and Jackson Databind; the Jackson one is described in [Jackson TCK](components/serde-jackson-tck.md) |
| `doc-examples/`, `src/main/docs/guide/` | Runnable examples and AsciiDoc guide; the Kotlin/KSP one is described in [Kotlin KSP example](components/example-kotlin-ksp.md) |
| `benchmarks/` | JMH benchmarks |
| `buildSrc/` | Gradle convention plugins |

## Coverage

Which wiki page describes each major source directory.

| Directory | Page |
|---|---|
| `serde-api/`, `serde-support/` | [Serde core](components/serde-core.md) |
| `serde-processor/` | [Annotation processor](components/serde-processor.md) |
| `serde-jackson/`, `serde-jsonb/`, `serde-yaml/` and the other format modules | [Format modules](components/format-modules.md) |
| `serde-jackson-tck/` | [Jackson TCK](components/serde-jackson-tck.md) |
| `doc-examples/example-kotlin-ksp/` | [Kotlin KSP example](components/example-kotlin-ksp.md) |
| `buildSrc/`, CI, docs, benchmarks | [Development](development.md) |

See [Serde core](components/serde-core.md), [Annotation processor](components/serde-processor.md) and [Development](development.md).
