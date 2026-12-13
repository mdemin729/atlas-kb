---
title: Interfaces
summary: Maven artifacts, public APIs, config prefixes and media types this repository provides, and the Micronaut/format libraries it consumes.
order: 15
sources:
  - gradle.properties
  - serde-api/build.gradle.kts
  - serde-jackson/build.gradle.kts
  - serde-jsonp/build.gradle.kts
  - serde-bson/build.gradle.kts
  - serde-yaml/build.gradle.kts
  - serde-jackson-cbor/build.gradle.kts
  - serde-oracle-jdbc-json/build.gradle.kts
  - serde-processor/build.gradle.kts
provides:
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-api"
    note: Public serialization API
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-support"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-processor"
    note: Annotation processor
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson-cbor"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-yaml"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jsonp"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jsonp-impl"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jsonb"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-bson"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-stax-xml"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-woodstox-xml"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-properties"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-protobuf"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-oracle-jdbc-json"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-bom"
consumes:
  - kind: package
    name: "io.micronaut:micronaut-context"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.micronaut:micronaut-jackson-core"
  - kind: package
    name: "io.micronaut:micronaut-inject-java"
    note: Annotation processing
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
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
    name: "com.fasterxml.jackson.dataformat:jackson-dataformat-cbor"
  - kind: package
    name: "org.snakeyaml:snakeyaml-engine"
  - kind: package
    name: "jakarta.json:jakarta.json-api"
  - kind: package
    name: "jakarta.json.bind:jakarta.json.bind-api"
  - kind: package
    name: "org.eclipse.parsson:parsson"
  - kind: package
    name: "org.mongodb:bson"
  - kind: package
    name: "com.oracle.database.jdbc:ojdbc"
    note: Driver artifact is resolved from the version catalog; exact coordinate not verified
---

# Interfaces

This is a library suite: it has no HTTP endpoints, topics or datastores of its own. Coordinates for consumed libraries are the conventional Maven coordinates of aliases in `gradle/libs.versions.toml` (not read in detail); treat group/artifact for third-party libraries as best-effort.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.serde:micronaut-serde-*` (see list above) | Group `io.micronaut.serde`, version 3.2.6; published to Sonatype snapshots and Maven Central | `gradle.properties`, `.github/workflows/gradle.yml` |
| other | `io.micronaut.serde.ObjectMapper` bean | Extends `io.micronaut.json.JsonMapper`; `JacksonJsonMapper` is `@Primary` | `serde-api/.../ObjectMapper.java`, `serde-jackson/.../JacksonJsonMapper.java:80` |
| other | `@Serdeable`, `@SerdeImport`, `@SerdeConfig` annotations | Opt types into serialization | `serde-api/.../annotation/Serdeable.java` |
| other | `Serializer` / `Deserializer` / `Serde` / `Encoder` / `Decoder` SPI | Custom serdes and new formats | `serde-api/.../Serde.java` |
| other | Config prefixes `micronaut.serde`, `.serialization`, `.deserialization`, `.jackson`, `.cbor`, `.jsonb`, `.format.yaml`, `.format.xml`, `.format.properties` | `@ConfigurationProperties` classes | `serde-api/.../config/*Configuration.java`, module `*Configuration.java` |
| other | Media types `application/cbor`, `application/yaml`, `application/x-yaml` | Message body handlers | `CborMediaTypes.java`, `YamlMediaTypes.java` |
| other | Annotation processor (`TypeElementVisitor`, annotation mappers) | Run automatically when on `annotationProcessor` path | `serde-processor/...` |
| other | Jakarta JSON-P and JSON-B provider implementations | `MicronautJsonProvider`, `MicronautJsonbProvider` | `serde-jsonp-impl`, `serde-jsonb` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `micronaut-context`, `micronaut-json-core` | Bean context, `JsonMapper` | `serde-api/build.gradle.kts:8-9` |
| package | `micronaut-jackson-core`, Jackson annotations | Streaming and annotations for `serde-jackson` | `serde-jackson/build.gradle.kts:37-38` |
| package | `micronaut-sourcegen-*` | Generator and annotations | `serde-api/build.gradle.kts:11`, `serde-processor/build.gradle.kts:9-11` |
| package | Jakarta JSON-P / JSON-B API, Eclipse Parsson | JSON-P/B modules | `serde-jsonp/build.gradle.kts`, `serde-jsonb/build.gradle.kts` |
| package | BSON library, SnakeYAML Engine, Jackson CBOR, Oracle JDBC driver | Format backends | respective `build.gradle.kts` |
| package | `micronaut-http` (`MediaType`, `MessageBodyHandler`) | Used by YAML/CBOR modules | `YamlMediaTypes.java`, `CborMediaTypes.java` |
| package | `micronaut-management` (compileOnly) | `HealthStatus` serdes | `serde-support/build.gradle.kts:17` |
| other | CI secrets `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `SONAR_TOKEN`, `GRADLE_ENTERPRISE_ACCESS_KEY` | Build/publish only (names only) | `.github/workflows/gradle.yml` |
