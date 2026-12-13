---
title: Annotation processor (serde-processor)
summary: Compile-time visitors that normalize Jackson/JSON-B/BSON/XML annotations into @SerdeConfig and generate serializer/deserializer classes with Micronaut Sourcegen.
order: 30
sources:
  - serde-processor/AGENTS.md
  - serde-processor/build.gradle.kts
  - serde-processor/src/main/java/io/micronaut/serde/processor/SerdeAnnotationVisitor.java
  - serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SerdeSourceGenVisitor.java
---

# Annotation processor (serde-processor)

Artifact `micronaut-serde-processor`. Depends on `serde-api`, `micronaut-sourcegen-model`, `-generator`, `-generator-java`, and `micronaut-core-processor` (`compileOnly`).

## Stages

1. **Annotation mapping** – classes in `processor/jackson`, `jackson/databind`, `jsonb`, `bson`, `xml`, `serde` implement Micronaut annotation mappers/transformers that translate foreign annotations (`@JsonProperty`, `@JsonbProperty`, `@BsonId`, `@JacksonXmlProperty`, ...) and `@Serdeable`/`@Serializable`/`@Deserializable` into `@SerdeConfig` metadata. `AwsRemapper` handles AWS Lambda event annotations.
2. **Validation and enrichment** – `SerdeAnnotationVisitor` (a `TypeElementVisitor<SerdeConfig, SerdeConfig>`) validates annotation use and adds property metadata such as names resolved through a naming strategy and type-level ignores.
3. **Source generation** – `SerdeSourceGenVisitor` runs after the annotation visitor and before the introspection is written, and emits "simple-shape" serializers and deserializers when possible. Generator packages: `sourcegen/beans`, `records`, `enums`; `SimpleSerdeShapeAnalyzer`/`SimpleSerdeShapeDecision` decide whether a type is simple enough, otherwise generation is skipped and the runtime serde is used (the visitor returns empty definitions "when both directions use the runtime serdes"). Generated class names use the prefix `Serde` (`SerdeSourceGenClassNaming`).

## Rules for changing it (from `serde-processor/AGENTS.md`)

- Generated code is hot-path: precompute context/config/property arguments in constructors or specific-serde creation, keep fields final and non-null, no per-property lookups.
- Use Sourcegen model APIs, not string assembly.
- Add tests comparing generated, runtime and Jackson Databind behaviour on the same payloads.

Consumers add it as `annotationProcessor(projects.micronautSerdeProcessor)`, as `serde-jackson` and `serde-support` do in their own builds.

See also [Serde core](serde-core.md), [Flows](../flows.md).
