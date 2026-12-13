---
title: Annotation processor (serde-processor)
summary: How the two TypeElementVisitors map Jackson/JSON-B/BSON/JAXB annotations onto @SerdeConfig, validate them, decide per type whether a serde can be generated, and emit Sourcegen classes (Java only).
order: 30
sources:
  - serde-processor
  - serde-processor/AGENTS.md
  - serde-processor/build.gradle.kts
  - serde-processor/src/main/java/io/micronaut/serde/processor/SerdeAnnotationVisitor.java
  - serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SerdeSourceGenVisitor.java
  - serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SimpleSerdeShapeAnalyzer.java
---

# Annotation processor (serde-processor)

Artifact `micronaut-serde-processor`. Depends on `serde-api` (`implementation`), `micronaut-sourcegen-model`, `-generator` and `-generator-java`, and `micronaut-core-processor` (`compileOnly`) (`serde-processor/build.gradle.kts`). Consumers add it as `annotationProcessor(projects.micronautSerdeProcessor)`; Kotlin consumers add it with `ksp(...)` (see [Kotlin KSP example](example-kotlin-ksp.md)).

## Registration and ordering

The processor is wired by `META-INF/services` files in `serde-processor/src/main/resources`:

| Service file | Content |
|---|---|
| `io.micronaut.inject.visitor.TypeElementVisitor` | `SerdeAnnotationVisitor`, `SerdeSourceGenVisitor` |
| `...AnnotationMapper`, `...AnnotationTransformer`, `...AnnotationRemapper` | The mapper, transformer and remapper classes listed below |

Visitors run from the highest order to the lowest. `SerdeAnnotationVisitor.getOrder()` is `IntrospectedTypeElementVisitor.POSITION + 100` and `SerdeSourceGenVisitor.getOrder()` is `POSITION + 50`, so annotation validation and enrichment runs first, the generator second, and both run before Micronaut writes the introspection (`SerdeSourceGenVisitor.java:222`).

```mermaid
flowchart TD
    src["User type with @Serdeable / foreign annotations"] --> map["Annotation mappers, transformers, remappers<br/>(processor/jackson, jsonb, bson, xml, serde)"]
    map -->|"@SerdeConfig metadata"| av["SerdeAnnotationVisitor<br/>(order POSITION+100)"]
    av -->|"SimpleSerdeShapeAnalyzer.analyze"| dec["SimpleSerdeShapeDecision<br/>stored as SOURCEGEN_* members"]
    dec --> sg["SerdeSourceGenVisitor<br/>(order POSITION+50)"]
    sg -->|"Sourcegen ClassDef"| out["SerdeTypeSerializer and SerdeTypeDeserializer<br/>(Java only)"]
    av --> intro["BeanIntrospection written by core"]
```

## Stage 1: annotation mapping

Mapping classes translate foreign annotations into `@SerdeConfig` (the `SerdeConfig` members are string constants in `serde-api/.../config/annotation/SerdeConfig.java`, e.g. `PROPERTY`, `INCLUDE`, `IGNORED`, `TYPE_NAME`, plus many `XML_*` markers).

| Package (`io.micronaut.serde.processor...`) | Handles | Style |
|---|---|---|
| `jackson` (about 35 classes, `Json*Mapper`) | `com.fasterxml.jackson.annotation.*`: `JsonProperty`, `JsonIgnore`, `JsonInclude`, `JsonCreator`, `JsonTypeInfo`, `JsonSubTypes`, `JsonUnwrapped`, `JsonView`, `JsonManagedReference`, `JsonAnyGetter`... | `NamedAnnotationMapper` |
| `jackson/databind` | `JsonSerialize`, `JsonDeserialize`, `JsonNaming` (also the Jackson 3 `tools.jackson.databind.annotation` names, see `isSerdeAnnotated`) | mappers |
| `jackson/AwsRemapper` | AWS Lambda's repackaged `com.amazonaws.lambda.thirdparty.com.fasterxml.jackson.annotation` renamed to the real package, then run through `JacksonAnnotationMapper.JACKSON_ANNOTATION_MAPPERS` | `PackageRenameRemapper` |
| `jsonb` | `jakarta.json.bind.annotation.*` (`JsonbProperty`, `JsonbTransient`, `JsonbCreator`, `JsonbDateFormat`, `JsonbNumberFormat`, `JsonbNillable`, `JsonbPropertyOrder`, `JsonbTypeAdapter`, `JsonbTypeSerializer/Deserializer`, `JsonbTypeInfo`) | `NamedAnnotationTransformer` (`JsonbTypeInfoMapper` is a mapper) |
| `bson` | `org.bson.codecs.pojo.annotations.*` (`BsonId`, `BsonProperty`, `BsonIgnore`, `BsonCreator`, `BsonDiscriminator`, `BsonRepresentation`) | transformers and a mapper |
| `xml` (about 25 classes) | Jackson XML (`JacksonXmlProperty`, `JacksonXmlElementWrapper`, `JacksonXmlText`, `JacksonXmlCData`, `JacksonXmlRootElement`) and JAXB (`XmlElement`, `XmlAttribute`, `XmlAccessorType`, `XmlID`, `XmlIDREF`, `XmlList`, `XmlMixed`, ...) | mappers |
| `serde` | `Serdeable`, `Serdeable.Serializable`, `Serdeable.Deserializable` | `SerdeableMapper` copies `validate` and `naming` members into `@SerdeConfig` |

Example of the shape: `JsonPropertyMapper` writes `property`, `readOnly`/`writeOnly` (from `access`), `required` (from `required` or `isRequired`), `namespace` (as `XML_NAMESPACE`) and a `@Bindable(defaultValue)`; `JsonbPropertyTransformer` writes `property` and `include = ALWAYS` when `nillable` is true.

## Stage 2: `SerdeAnnotationVisitor`

`SerdeAnnotationVisitor implements TypeElementVisitor<SerdeConfig, SerdeConfig>` and subscribes to the annotation packages of Jackson 2 and 3 (`tools.jackson.*`), JSON-B, BSON, JAXB and Micronaut's own (`getSupportedAnnotationNames`).

- **Validation** (throws `ProcessingException` unless `validate=false`, tracked in `failOnError`): static methods, `void` getters, wrong parameter counts on `@JsonProperty`/`@JsonGetter`/`@JsonSetter`; at most one any-getter, any-setter, `@JsonValue` and `@JsonKey` per type; any-getter/any-setter fields must be `Map`; an any-getter cannot be unwrapped or a `@JsonValue`; any-setter cannot combine with `DELEGATING` creators. Record components are exempt from duplicate checks (`isSameRecordComponent`).
- **Enrichment** (`visitProperties` and helpers): resolves JAXB defaults (`XmlAccessorType` NONE handling, element refs, ids, collections), Jackson identity info and identity references (object identity maps to `IdReferenceSerializer`/`IdReferenceDeserializer`), property order (including alphabetic), naming strategy names, package-level `include` and format settings, `@SerdeImport` including repeated imports and mixins.
- **Source generation decision** (`applySourceGenDecision`, `SerdeAnnotationVisitor.java:1141`): runs `SimpleSerdeShapeAnalyzer.analyze(element)` and records the outcome on the type as `SerdeConfig.SOURCEGEN_SHAPE`, `SOURCEGEN_SERIALIZER_ELIGIBLE`, `SOURCEGEN_DESERIALIZER_ELIGIBLE`, `SOURCEGEN_*_FALLBACK_REASONS` and, when eligible, `SOURCEGEN_SERIALIZER_CLASS` / `SOURCEGEN_DESERIALIZER_CLASS` (the names `SerdeSourceGenClassNaming` produces). How the runtime consumes these members was not traced. If the type carries `@SerdeableGenerated` with `required` (default true) and not `skip`, and a non-skipped direction is ineligible, compilation fails with "Source-generated serializer required for ... Fallback reasons: ...".

## Stage 3: eligibility analysis

`SimpleSerdeShapeAnalyzer.analyze` produces a `SimpleSerdeShapeDecision(shapeKind, serializerEligible, deserializerEligible, fallback reasons per direction)`. Shape kinds: `RECORD`, `CONSTRUCTOR_BEAN` (every property bound by the primary constructor, generated like a record), `DEFAULT_CONSTRUCTOR_BEAN`, `ENUM`, `UNSUPPORTED`. Types without `@Serdeable` (or the `Serializable`/`Deserializable` stereotype for the direction) get `SOURCEGEN_SKIPPED` for that direction.

The checks run as ordered phases and stop once both directions have fallen back:

| Phase | Falls back when |
|---|---|
| shape kind | unsupported shape; bean with an unsupported serialized/deserialized property; enum with any Jackson annotation other than the XML ones |
| type structure | subtype config on the type or a supertype or property types (`SUBTYPED`), `@JsonUnwrapped` (`UNWRAPPED`), document ids, JAXB mixed/accessor type/root element |
| accessors | any-getter / any-setter (`ANY_GETTER`, `ANY_SETTER`), an introspection builder (deserializer only), content `include` (`INCLUDE`), member-level property order (`PROPERTY_ORDER`) |
| type configuration | Jackson annotations outside `SUPPORTED_JACKSON_ANNOTATIONS` (`JsonProperty`, `JsonGetter`, `JsonIgnore`, `JsonIgnoreProperties`, `JsonIgnoreType`, `JsonIncludeProperties`, `JsonPropertyOrder`, `JsonInclude`, `JsonAlias`, descriptions, four Jackson XML annotations), unsupported `SerdeConfig` metadata |
| value overrides | `@JsonValue`, `@JsonKey`, custom serde class, custom naming |
| serde-as overrides | `serAs`/`deserAs` on the type or properties, property-level serializable overrides |
| property shapes | `DELEGATING` creator (`COMPLEX_CREATOR`), direct `Iterable` properties, duplicate serialized names, unsupported property config, `@BsonRepresentation`, unsupported getter methods, complex enum customisation (`COMPLEX_ENUM`) |

A type that falls back keeps working: the runtime object serdes in [serde-support](serde-core.md) serialize it from the introspection.

## Stage 4: `SerdeSourceGenVisitor`

Handles types annotated with `Serdeable`, `SerdeableGenerated`, `Serdeable.Serializable/Deserializable` or a JAXB root/type/enum/accessor annotation. `start()` resolves a Sourcegen `SourceGenerator` for the compilation language; **for Kotlin it sets none**, so no serdes are generated under KSP (`SerdeSourceGenVisitor.java:86`). For Java it emits classes named by `SerdeSourceGenClassNaming`: package + `Serde` + the type's local name with `.` and `$` replaced by `_` + `Serializer` or `Deserializer` (nested `Outer.Inner` becomes `SerdeOuter_InnerSerializer`). A set of already written names prevents duplicate writes.

Generator packages:

| Package | Classes | Output |
|---|---|---|
| `sourcegen/records` | `RecordSerdeShapeResolver`, `RecordSerializerSourceGen`, `RecordDeserializerSourceGen` | Record and constructor-bound beans |
| `sourcegen/beans` | `BeanSerdeShapeResolver`, `BeanSerializerSourceGen`, `BeanDeserializerSourceGen` | Default-constructor beans; properties resolved per direction the way the runtime serdes resolve them, writable-but-excluded properties skipped silently on read |
| `sourcegen/enums` | `EnumSerdeShapeResolver`, `EnumSerializerSourceGen`, `EnumDeserializerSourceGen` | Enums |
| `sourcegen` | `SerdeInclusionSourceGen`, `SerdeSourceGenPropertyOrder`, `SerdeSourceGenGetterMethods`, `SerdeSourceGenRecursion`, `SerdeSourceGenSwitches`, `SerdeSourceGenNames` | Shared helpers |

Generated serializers precompute static `KEY_n` and `ARGUMENT_n` fields per property and use `Keys`/`KeysAwareEncoder` for key writing; they wrap exceptions with property paths via `GeneratedSerdeExceptionUtil` and resolve nested serializers lazily via `GeneratedSerdeLazyUtil`. They go through `GeneratedSerdeFallbackUtil` so runtime features still apply (see [Serde core](serde-core.md)). If the shape cannot be resolved after the analyzer said yes, the visitor emits an abstract stub class implementing `Serializer<T>`/`Deserializer<T>`.

## Rules for changing it (from `serde-processor/AGENTS.md`)

- Generated code is hot-path: precompute context, config and property arguments in constructors or specific-serde creation, keep fields final and non-null, no per-property lookups.
- Use Sourcegen model APIs, not string assembly.
- Add tests comparing generated, runtime and Jackson Databind behaviour on the same payloads (the [Jackson TCK](serde-jackson-tck.md) is the shared suite).

See also [Serde core](serde-core.md), [Flows](../flows.md).
