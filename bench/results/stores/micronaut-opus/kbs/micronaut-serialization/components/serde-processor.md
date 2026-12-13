---
title: serde-processor
summary: Compile-time side - SerdeAnnotationVisitor validation, Jackson/JSON-B/BSON/JAXB annotation mappers, and SerdeSourceGenVisitor which generates Serde<Type>Serializer/Deserializer classes for simple shapes.
order: 40
sources:
  - serde-processor/build.gradle.kts
  - serde-processor/AGENTS.md
  - serde-processor/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
  - serde-processor/src/main/java/io/micronaut/serde/processor/SerdeAnnotationVisitor.java
  - serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SerdeSourceGenVisitor.java
  - serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SerdeSourceGenClassNaming.java
  - serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SimpleSerdeShapeDecision.java
  - serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/beans/BeanSerializerSourceGen.java
---

# serde-processor

Artifact `io.micronaut.serde:micronaut-serde-processor`. Applications put it on the `annotationProcessor` (or KSP / Groovy) path next to `micronaut-inject-java`. It depends on `serde-api` and Micronaut Sourcegen (`micronaut-sourcegen-model`, `-generator`, `-generator-java`), with `micronaut-core-processor` as `compileOnly` (`serde-processor/build.gradle.kts`).

## What it registers

| SPI file under `META-INF/services/` | Implementations |
|---|---|
| `io.micronaut.inject.visitor.TypeElementVisitor` | `SerdeAnnotationVisitor`, `sourcegen.SerdeSourceGenVisitor` |
| `io.micronaut.inject.annotation.AnnotationMapper` | Jackson (`processor.jackson.*`), Jackson databind for both Jackson 3 and Jackson 2 packages (`processor.jackson.databind.*` and their `$Jackson2` variants), `JsonbNillableTransformer`, `JsonbTypeInfoMapper`, `BsonRepresentationMapper`, `serde.SerdeableMapper` / `SerializableMapper` / `DeserializableMapper`, Jackson XML and JAXB mappers (`processor.xml.*`) |
| `io.micronaut.inject.annotation.AnnotationTransformer` | BSON transformers (`BsonPropertyTransformer`, `BsonIgnoreTransformer`, `BsonCreatorTransformer`, `BsonIdTransformer`, `BsonDiscriminatorTransformer`) and JSON-B transformers (`JsonbPropertyTransformer`, `JsonbTransientTransformer`, `JsonbCreatorTransformer`, `JsonbDateFormatTransformer`, ...) |
| `io.micronaut.inject.annotation.AnnotationRemapper` | `jackson.AwsRemapper` only |

## Package structure

| Package | Responsibility |
|---|---|
| `io.micronaut.serde.processor` | `SerdeAnnotationVisitor` — validation and metadata enrichment |
| `...processor.jackson` | Mappers for `com.fasterxml.jackson.annotation.*` (`JsonProperty`, `JsonIgnore`, `JsonCreator`, `JsonSubTypes`, `JsonTypeInfo`, `JsonUnwrapped`, `JsonValue`, `JsonView`, `JsonInclude`, `JsonFormat`, `JsonAnyGetter`/`Setter`, managed/back references, ...) onto `@SerdeConfig` |
| `...processor.jackson.databind` | `JsonSerialize`, `JsonDeserialize`, `JsonNaming` (both `com.fasterxml.jackson.databind.annotation` and `tools.jackson.databind.annotation`) |
| `...processor.jsonb` | `jakarta.json.bind.annotation.*` (`JsonbProperty`, `JsonbTransient`, `JsonbCreator`, `JsonbDateFormat`, `JsonbTypeAdapter`, `JsonbTypeInfo`, ...) |
| `...processor.bson` | `org.bson.codecs.pojo.annotations.*` (`BsonId`, `BsonProperty`, `BsonDiscriminator` with default discriminator `_t`, `BsonCreator`, `BsonIgnore`, `BsonRepresentation`) |
| `...processor.xml` | JAXB (`jakarta.xml.bind.annotation.*`) and Jackson XML (`JacksonXmlProperty`, `JacksonXmlRootElement`, `JacksonXmlText`, `JacksonXmlCData`, `JacksonXmlElementWrapper`) |
| `...processor.serde` | Mappers for `@Serdeable`, `@Serdeable.Serializable`, `@Serdeable.Deserializable` |
| `...processor.sourcegen` (+ `beans`, `records`, `enums`) | Generated serde shape analysis and code generation |

Because annotations from several ecosystems are all normalized to `@SerdeConfig`, the runtime and the generated serdes only ever read one metadata model.

## SerdeAnnotationVisitor

`SerdeAnnotationVisitor` (`serde-processor/src/main/java/io/micronaut/serde/processor/SerdeAnnotationVisitor.java:80`) handles types annotated from the families `com.fasterxml.jackson.annotation.*`, `jakarta.json.bind.annotation.*`, `io.micronaut.serde.annotation.*`, `org.bson.codecs.pojo.annotations.*`, `io.micronaut.serde.config.annotation.*`, `tools.jackson.databind.annotation.*`, `tools.jackson.dataformat.*` and `jakarta.xml.bind.annotation.*` (`getSupportedAnnotationNames`, line 125). It:

- Validates definitions and raises `ProcessingException` (fails compilation when `validate = true`), e.g. "A field annotated with AnyGetter must be a Map", "Only a single AnySetter field is supported", "A JsonValue field is already defined" (lines 146-200).
- Resolves property names through naming strategies, creator modes (`SerCreatorMode.PROPERTIES` / `DELEGATING`), identity/reference annotations (`JsonIdentityInfo`, `XmlID`/`XmlIDREF`, wiring `IdReferenceSerializer` / `IdReferenceDeserializer`), any-getter/setter, `JsonValue`/`JsonKey`.
- Uses `SimpleSerdeShapeAnalyzer` to record generated-serde eligibility on the type metadata (`sourcegen*` members of `@SerdeConfig`).

## SerdeSourceGenVisitor (generated serdes)

`SerdeSourceGenVisitor` (`.../sourcegen/SerdeSourceGenVisitor.java:56`) visits types annotated with `@Serdeable`, `@SerdeableGenerated`, `@Serdeable.Serializable`, `@Serdeable.Deserializable` or the JAXB type annotations `XmlRootElement`, `XmlType`, `XmlEnum`, `XmlAccessorOrder`, `XmlAccessorType`.

### Ordering

`getOrder()` returns `IntrospectedTypeElementVisitor.POSITION + 50`: visitors run from highest to lowest order, so this visitor runs **after** `SerdeAnnotationVisitor` has enriched property metadata and **before** the bean introspection is written (line 222). It is an `ISOLATING` visitor (incremental-compilation friendly).

### Language support

In `start()`, Kotlin (KSP) disables generation entirely — the generated model is Java source that KSP cannot compile (raw `Argument` types). Kotlin types always use runtime serdes. Otherwise the Sourcegen backend for the compiling language is used (`SourceGenerators.findByLanguage`).

### Shape analysis and fallback

`SimpleSerdeShapeAnalyzer.analyze(element)` returns a `SimpleSerdeShapeDecision` with a `ShapeKind` and, per direction, eligibility plus fallback reasons (`SimpleSerdeShapeDecision.java:31-74`):

| ShapeKind | Generator used |
|---|---|
| `RECORD`, `CONSTRUCTOR_BEAN` (all properties bound through the primary constructor) | `records.RecordSerializerSourceGen` / `RecordDeserializerSourceGen` |
| `DEFAULT_CONSTRUCTOR_BEAN` | `beans.BeanSerializerSourceGen` / `BeanDeserializerSourceGen` |
| `ENUM` | `enums.EnumSerializerSourceGen` / `EnumDeserializerSourceGen` |
| `UNSUPPORTED` | none — runtime serdes |

Fallback reasons: `UNWRAPPED`, `ANY_GETTER`, `ANY_SETTER`, `INCLUDE`, `PROPERTY_ORDER`, `UNSUPPORTED_ANNOTATIONS`, `COMPLEX_CREATOR`, `COMPLEX_ENUM`, `SUBTYPED`, `SOURCEGEN_SKIPPED`, `UNSUPPORTED_SHAPE`. With `@SerdeableGenerated(required = true)` (the default for that annotation) a non-skipped direction that cannot be generated fails compilation; otherwise the type silently uses runtime serdes.

### Generated class shape

- Name: `<package>.Serde<LocalName>Serializer` / `...Deserializer`, nested class separators `.`/`$` replaced by `_` (`SerdeSourceGenClassNaming.java:40`).
- Annotated `@Prototype`, `@Internal`, `@Generated("Micronaut")`, and a `@SuppressWarnings` for NullAway. When properties are accessed through fields the class is also `@Secondary` (`BeanSerializerSourceGen.java:204-241`).
- Bean serializers implement both `Serializer<T>` and `ObjectSerializer<T>` and generate `createSpecific`, `serialize` and `serializeInto`. Their constructor takes context/argument parameters (`@Parameter`), which is what `DefaultSerdeRegistry` recognises as a "specific" serde created per type (see [serde-support](serde-support.md)).
- Nested property serdes, precomputed `Argument`s and inclusion settings become final fields resolved once at construction (`serde-processor/AGENTS.md`).

Duplicate class names within one compilation are suppressed via `writtenGeneratedClassNames`.

## Non-obvious behaviour

- The visitor emits an abstract placeholder class (implementing `Serializer<T>`/`Deserializer<T>`) when the decision is eligible but no concrete shape resolver matched (`SerdeSourceGenVisitor.java:154-160`).
- Generated serdes stand down while a `SerdeDeserializationPreInstantiateCallback` bean exists, because only runtime deserializers invoke that callback (`DefaultSerdeRegistry.java:80-83`, `286-288`).
- Generated serdes are written only for the exact type they declare; the registry never selects them for a sub- or supertype (`DefaultSerdeRegistry.java:369-375`).
- Tests for this module compile fixtures with both the Java and Groovy compilers (`micronaut-inject-groovy` test dependency).
