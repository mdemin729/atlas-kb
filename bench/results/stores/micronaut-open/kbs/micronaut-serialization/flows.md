---
title: Flows
summary: Build-time serde generation and runtime serialize/deserialize flows, including serde lookup precedence in DefaultSerdeRegistry.
order: 50
sources:
  - serde-processor/src/main/java/io/micronaut/serde/processor/SerdeAnnotationVisitor.java
  - serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SerdeSourceGenVisitor.java
  - serde-support/src/main/java/io/micronaut/serde/support/DefaultSerdeRegistry.java
  - serde-jackson/src/main/java/io/micronaut/serde/jackson/JacksonJsonMapper.java
---

# Flows

## Compile time: from `@Serdeable` to generated serde

```mermaid
sequenceDiagram
    participant javac as javac + Micronaut inject-java
    participant map as Annotation mappers
    participant vis as SerdeAnnotationVisitor
    participant gen as SerdeSourceGenVisitor
    participant sg as Sourcegen
    javac->>map: map Jackson, JSON-B, BSON, XML annotations to SerdeConfig
    javac->>vis: visit type, validate and enrich property metadata
    javac->>gen: visit type (runs after vis, before introspection is written)
    gen->>gen: shape analysis, simple bean, record or enum?
    alt simple shape
        gen->>sg: model serializer and deserializer classes
        sg-->>javac: generated Serde-prefixed sources
    else not simple
        gen-->>javac: nothing generated, runtime serde used
    end
```

The ordering requirement is documented in `SerdeSourceGenVisitor.java` (~line 217): generation must see metadata added by `SerdeAnnotationVisitor`.

## Run time: writing a value

```mermaid
sequenceDiagram
    participant app as Application
    participant om as ObjectMapper (JacksonJsonMapper)
    participant reg as DefaultSerdeRegistry
    participant ser as Serializer
    participant enc as Encoder
    app->>om: writeValueAsBytes(value)
    om->>reg: findSerializer(type)
    reg-->>om: declared bean, generated or runtime serializer
    om->>enc: create encoder over output
    om->>ser: serialize(encoder, context, type, value)
    ser->>enc: encodeKey and encode values
```

Lookup precedence (`DefaultSerdeRegistry.java`): a serde bean declared for exactly the type replaces a generated serde; generated serdes are used only for their exact type (not for supertypes or subtypes, because discriminators and subtype properties would be lost); otherwise runtime object serdes built from bean introspections are used. Reading is symmetric through `Deserializer` and `Decoder`.

## Format swap

Only the `Encoder`/`Decoder` and mapper differ per format (`serde-yaml`, `serde-jackson-cbor`, ...). Serializers do not change, which is why generated serdes work for every format. See [Format modules](components/format-modules.md).
