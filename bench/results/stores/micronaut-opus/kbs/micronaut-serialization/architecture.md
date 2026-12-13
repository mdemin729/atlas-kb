---
title: Architecture
summary: C4-style view of micronaut-serialization - the API / runtime / processor / format-module layering, how modules depend on each other, key design decisions and the directory map.
order: 10
sources:
  - settings.gradle.kts
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.serde-module.gradle
  - serde-api/build.gradle.kts
  - serde-support/build.gradle.kts
  - serde-processor/build.gradle.kts
  - serde-jackson/build.gradle.kts
  - serde-support/src/main/java/io/micronaut/serde/support/DefaultSerdeRegistry.java
  - serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SerdeSourceGenVisitor.java
  - AGENTS.md
---

# Architecture

Micronaut Serialization is a **library** (a set of Maven artifacts under the group `io.micronaut.serde`), not a service. It plugs into the Micronaut Framework's `JsonMapper` abstraction and replaces Jackson Databind with serializers and deserializers that are derived from **build-time** information: bean introspections produced by the Micronaut annotation processor and, where the type shape allows it, source code generated per type.

## Context view

```mermaid
flowchart LR
    dev["Application developer<br/>annotates types with @Serdeable"]
    subgraph app["Micronaut application (user code)"]
        compile["javac / KSP / Groovy compile<br/>with micronaut-serde-processor"]
        runtime["Application runtime<br/>ApplicationContext"]
    end
    serde["Micronaut Serialization<br/>io.micronaut.serde:*"]
    core["Micronaut Core<br/>micronaut-context, micronaut-json-core,<br/>micronaut-http"]
    sourcegen["Micronaut Sourcegen<br/>model + Java generator"]
    parsers["Format libraries<br/>jackson-core 3, parsson, bson,<br/>snakeyaml-engine, jackson-dataformat-cbor,<br/>woodstox, ojdbc8"]
    jakarta["Jakarta JSON-P / JSON-B SPI consumers"]

    dev --> compile
    compile -->|"runs annotation visitors"| serde
    serde -->|"generates code via"| sourcegen
    runtime -->|"injects ObjectMapper / JsonMapper"| serde
    serde -->|"implements JsonMapper, MessageBodyHandler"| core
    serde -->|"streams tokens through"| parsers
    jakarta -->|"ServiceLoader JsonProvider / JsonbProvider"| serde
```

Users of the library are:

- **Micronaut applications**, which get an `ObjectMapper` bean (a sub-interface of `io.micronaut.json.JsonMapper`) and use it directly or implicitly through Micronaut HTTP body handling.
- **Non-DI code**, via `ObjectMapper.getDefault()` / `ObjectMapper.create(...)`, which bootstrap a reduced `ApplicationContext` (`serde-api/src/main/java/io/micronaut/serde/ObjectMappers.java`).
- **Jakarta JSON-P / JSON-B clients**, which discover `MicronautJsonProvider` and `MicronautJsonbReflectionProvider` through `META-INF/services`.

There are no network services, databases or queues involved; the "external systems" are libraries and the Micronaut compile-time and runtime infrastructure.

## Container / module view

The Gradle build (`settings.gradle.kts`) contains four kinds of projects:

| Layer | Projects | Role |
|---|---|---|
| API | `serde-api` | Public contracts: `Serializer`, `Deserializer`, `Serde`, `Encoder`, `Decoder`, `ObjectMapper`, `SerdeRegistry`, annotations (`@Serdeable`, `@SerdeImport`, `@SerdeableGenerated`, `@SerdeConfig`), configuration interfaces, exceptions. |
| Compile time | `serde-processor` | Micronaut `TypeElementVisitor`s and annotation mappers that translate Jackson / JSON-B / BSON / JAXB annotations into `@SerdeConfig` metadata, validate definitions and generate per-type serdes with Micronaut Sourcegen. |
| Runtime core | `serde-support` | `DefaultSerdeRegistry`, introspection lookup, the runtime (reflection-free, introspection-driven) object serializers/deserializers, built-in serdes for JDK types, collections, temporals. |
| Format modules | `serde-jackson`, `serde-jsonp`, `serde-jsonp-impl`, `serde-jsonb`, `serde-bson`, `serde-jackson-cbor`, `serde-yaml`, `serde-stax-xml`, `serde-woodstox-xml`, `serde-properties`, `serde-protobuf`, `serde-oracle-jdbc-json` | Each provides an `Encoder`/`Decoder` pair over a concrete parser and an `ObjectMapper` bean; some add HTTP body handlers or Jakarta SPI providers. |
| Publishing | `serde-bom` | Maven BOM aligning all published modules. |
| Test kits / suites | `serde-tck`, `serde-tck-tests`, `serde-jackson-tck`, `serde-xml-tck`, `serde-yaml-tck`, `serde-properties-tck`, `serde-jaxb-tck`, `test-suite-*`, `tests:jsonp-tck`, `tests:jsonb-tck` | Shared test suites run against both Micronaut Serialization and Jackson Databind for parity, plus the official Jakarta TCKs. |
| Docs / perf | `doc-examples:*`, `benchmarks` | Runnable guide examples (Java, Groovy, Kotlin, KSP, Python) and JMH benchmarks. |

```mermaid
flowchart TD
    api["serde-api"]
    support["serde-support"]
    processor["serde-processor"]
    jackson["serde-jackson"]
    jsonp["serde-jsonp"]
    jsonpimpl["serde-jsonp-impl"]
    jsonb["serde-jsonb"]
    bson["serde-bson"]
    cbor["serde-jackson-cbor"]
    yaml["serde-yaml"]
    stax["serde-stax-xml"]
    woodstox["serde-woodstox-xml"]
    props["serde-properties"]
    proto["serde-protobuf"]
    oracle["serde-oracle-jdbc-json"]

    support --> api
    processor -->|"implementation"| api
    support -.->|"annotationProcessor"| processor
    jackson --> support
    jsonp --> support
    bson --> support
    yaml --> support
    stax --> support
    proto --> support
    oracle --> support
    props --> jsonp
    cbor --> jackson
    jsonb --> jackson
    jsonb --> jsonpimpl
    woodstox --> stax
```

All format modules also have an `api` dependency on `serde-api` and an `implementation` dependency on `serde-support` (omitted from the diagram for brevity); see the module `build.gradle.kts` files. `serde-jsonp-impl` is the exception: it depends only on `jakarta.json-api` and `micronaut-jackson-core` (`serde-jsonp-impl/build.gradle.kts`).

Component pages:

- [serde-api](components/serde-api.md) — contracts, annotations, configuration.
- [serde-processor](components/serde-processor.md) — compile-time visitors and generated serdes.
- [serde-support](components/serde-support.md) — the runtime registry and runtime serdes.
- [Format modules](components/format-modules.md) — one section per wire format.

## Key design decisions

### Build-time metadata instead of reflection

Serializers never call `java.lang.reflect`. Type information comes from `BeanIntrospection` (generated by `@Introspected`, which `@Serdeable` is meta-annotated with) and from `@SerdeConfig` annotation metadata the processor attaches. `AGENTS.md` states the rule explicitly: "Do not introduce reflection-based behavior; Micronaut serialization should remain friendly to build-time analysis and GraalVM native images." The one deliberate exception is the JSON-B reflection fallback in `serde-jsonb` (`MicronautJsonbReflectionProvider`, gated by `micronaut.serde.jsonb.reflection`), needed to pass the JSON-B TCK for un-annotated classes.

### Two serde paths: generated and runtime

For "simple" shapes (plain beans, records, enums) `SerdeSourceGenVisitor` emits dedicated `Serde<Type>Serializer` / `Serde<Type>Deserializer` classes at compile time. Anything needing runtime behaviour (subtypes, unwrapping, custom naming, any-getters, etc.) falls back to the introspection-driven `ObjectSerializer` / `ObjectDeserializer` in `serde-support`. Both paths must produce identical output; `AGENTS.md` requires tests comparing generated vs runtime vs Jackson Databind. See [serde-processor](components/serde-processor.md) and [Flows](flows.md).

### Format-neutral Encoder/Decoder

All serdes write to the abstract `Encoder` and read from `Decoder` (`serde-api/src/main/java/io/micronaut/serde/Encoder.java`, `Decoder.java`). A format module only implements those two interfaces plus an `ObjectMapper`; the same generated serde serves JSON, BSON, CBOR, YAML, XML, properties and protobuf.

### Registry resolved through the bean context

`DefaultSerdeRegistry` collects all `Serializer`/`Deserializer` bean definitions (user-defined and generated), plus built-in serdes registered programmatically, and caches the resolved serde per `TypeKey` in a `ConcurrentHashMap` (`serde-support/src/main/java/io/micronaut/serde/support/DefaultSerdeRegistry.java:89`). Custom serdes therefore are just beans.

### Hot-path discipline

Serializers are runtime hot paths. Configuration, feature flags and nested serdes are resolved once in `createSpecific(...)` and stored in final fields; per-property paths avoid annotation lookups (`AGENTS.md`, `serde-processor/AGENTS.md`).

### Jackson 3 streaming only, never databind

`serde-jackson` uses `tools.jackson.core` (Jackson 3) streaming APIs; Jackson Databind is excluded or `compileOnly` in format modules (`serde-jsonp/build.gradle.kts`, `serde-jackson-cbor/build.gradle.kts`). Jackson annotations (`com.fasterxml.jackson.annotation.*`) are still *recognised* by the processor so existing models work unchanged.

### Several ObjectMapper beans, one primary

Each format module registers its own `ObjectMapper` bean; precedence is controlled by `@Primary`, `@Order` and `@Secondary`/`@Named`:

| Bean | Qualifier / precedence | Source |
|---|---|---|
| `JacksonJsonMapper` | `@Primary` | `serde-jackson/.../JacksonJsonMapper.java:80` |
| `JsonStreamMapper` | none | `serde-jsonp/.../JsonStreamMapper.java:59` |
| `BsonJsonMapper` | `@Order(100)` | `serde-bson/.../BsonJsonMapper.java:45` |
| `CborObjectMapper` | `@Order(150)` | `serde-jackson-cbor/.../CborObjectMapper.java:81` |
| `OracleJdbcJsonTextObjectMapper` | `@Order(199)` | `serde-oracle-jdbc-json/.../OracleJdbcJsonTextObjectMapper.java:41` |
| `BsonBinaryMapper`, `OracleJdbcJsonBinaryObjectMapper` | `@Order(200)` | respective classes |
| `YamlObjectMapper` | `@Named("yaml") @Secondary` | `serde-yaml/.../YamlObjectMapper.java:64` |
| `PropertiesMapper` | `@Named("properties") @Secondary` | `serde-properties/.../PropertiesMapper.java:60` |
| `XmlObjectMapper` | `@Named("xml")` | `serde-stax-xml/.../XmlObjectMapper.java:56` |
| `ProtobufMapper` | `@Bean(typed = ProtobufMapper.class)`, `@Experimental` | `serde-protobuf/.../ProtobufMapper.java:56` |

## Constraints

- Java toolchain 25 in CI (`.github/workflows/gradle.yml`); generated code targets Java source. Kotlin (KSP) compilation skips source generation and uses runtime serdes (`SerdeSourceGenVisitor.start`).
- Binary compatibility is checked per module with `japiCmp` (`micronautBuild.binaryCompatibility` in module builds); public API changes need approval (`AGENTS.md`).
- Micronaut Sourcegen version is forced above the version from the Micronaut Core BOM (`buildSrc/src/main/groovy/io.micronaut.build.internal.serde-base.gradle`).
- NullAway / Error Prone run on module code (`io.micronaut.build.internal.convention-nullaway`).

## Directory layout

| Path | Contents |
|---|---|
| `serde-api/`, `serde-support/`, `serde-processor/` | Core modules (see component pages) |
| `serde-<format>/` | Format modules |
| `serde-*-tck/`, `serde-tck-tests/`, `test-suite-*/`, `tests/` | Test kits and suites |
| `serde-bom/` | BOM |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.serde-*` |
| `gradle/libs.versions.toml` | Version catalog |
| `src/main/docs/guide/` | AsciiDoc user guide (`toc.yml`) |
| `doc-examples/` | Runnable examples used by the guide |
| `benchmarks/` | JMH benchmarks |
| `.github/workflows/` | CI, TCK, release, publishing |
| `.agents/skills/`, `AGENTS.md` | Contributor/agent guidance |
