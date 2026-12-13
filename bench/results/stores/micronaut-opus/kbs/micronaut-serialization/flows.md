---
title: Runtime flows
summary: Sequence diagrams for compile-time serde generation, serializing an object with the JSON mapper, deserializing with generated vs runtime serdes, and static ObjectMapper.getDefault() bootstrap.
order: 70
sources:
  - serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SerdeSourceGenVisitor.java
  - serde-jackson/src/main/java/io/micronaut/serde/jackson/JacksonJsonMapper.java
  - serde-support/src/main/java/io/micronaut/serde/support/DefaultSerdeRegistry.java
  - serde-support/src/main/java/io/micronaut/serde/support/deserializers/ObjectDeserializer.java
  - serde-api/src/main/java/io/micronaut/serde/ObjectMappers.java
---

# Runtime flows

## 1. Compile time: from `@Serdeable` to generated serdes

```mermaid
sequenceDiagram
    participant javac as Java compiler
    participant mappers as Annotation mappers
    participant sav as SerdeAnnotationVisitor
    participant sgv as SerdeSourceGenVisitor
    participant intro as Introspection writer
    participant sg as Sourcegen Java generator

    javac->>mappers: map Jackson / JSON-B / BSON / JAXB annotations
    mappers-->>javac: SerdeConfig metadata on elements
    javac->>sav: visitClass / visitField / visitMethod
    sav->>sav: validate, resolve names, record sourcegen eligibility
    javac->>sgv: visitClass (order POSITION + 50)
    sgv->>sgv: SimpleSerdeShapeAnalyzer.analyze
    alt serializer or deserializer eligible
        sgv->>sg: write ClassDef SerdeTypeSerializer / SerdeTypeDeserializer
        sg-->>javac: new source files, compiled as Prototype beans
    else not eligible
        sgv-->>javac: nothing generated, runtime serdes used
    end
    javac->>intro: write BeanIntrospection for the type
```

Walkthrough: annotation mappers/transformers first normalize all third-party annotations to `@SerdeConfig`. `SerdeAnnotationVisitor` validates the model (compile errors for invalid combinations) and records generated-serde eligibility. `SerdeSourceGenVisitor` then generates `Serde<Name>Serializer` / `Serde<Name>Deserializer` for eligible records, constructor-bound beans, default-constructor beans and enums. The bean introspection is always written too, because the runtime path, `@SerdeImport`ed types and subtypes rely on it. Details: [serde-processor](components/serde-processor.md).

## 2. Serializing with the default JSON mapper

```mermaid
sequenceDiagram
    participant app as Application or HTTP layer
    participant mapper as JacksonJsonMapper
    participant reg as DefaultSerdeRegistry
    participant ctx as EncoderContext
    participant ser as Serializer
    participant enc as JacksonEncoder

    app->>mapper: writeValueAsBytes(value)
    mapper->>reg: newEncoderContext(view)
    reg-->>mapper: ctx (one per document)
    mapper->>ctx: findSerializer(Argument)
    ctx->>reg: findSerializer, cached per TypeKey
    reg-->>ctx: generated serde, custom bean, built-in or ObjectSerializer
    mapper->>ser: createSpecific(ctx, Argument)
    mapper->>enc: JacksonEncoder.create(generator, limits)
    mapper->>ser: serialize(enc, ctx, Argument, value)
    ser->>enc: encodeObject, encodeKey, encodeString ...
    mapper->>ctx: close
    mapper-->>app: byte array
```

Walkthrough (`JacksonJsonMapper.java:250-262`, `357-375`): a fresh `EncoderContext` per document isolates managed references and object identities between documents. If the mapper was created with `createSpecific(type)` for this type, the pre-resolved serializer is used instead of a registry lookup. `null` values are written directly with `writeNull()` without calling a serializer.

## 3. Deserializing: generated vs runtime path

```mermaid
sequenceDiagram
    participant mapper as JacksonJsonMapper
    participant reg as DefaultSerdeRegistry
    participant bc as BeanContext
    participant gen as Generated deserializer
    participant od as ObjectDeserializer
    participant dec as JacksonDecoder

    mapper->>reg: findDeserializer(Argument of Book)
    alt generated SerdeBookDeserializer exists for exactly Book
        reg->>reg: wrap as SpecificBeanDeserializer
        mapper->>reg: createSpecific(ctx, Argument)
        reg->>bc: create Prototype bean with ctx and Argument
        bc-->>mapper: gen
        mapper->>gen: deserializeNullable(dec, ctx, type)
        gen->>dec: decodeObject, decodeKey, decodeString ...
    else no dedicated bean
        reg-->>mapper: od
        mapper->>od: createSpecific(ctx, Argument)
        od->>od: build DeserBean from BeanIntrospection
        od-->>mapper: Simple, RecordLike, Subtyped or Specific deserializer
        mapper->>od: deserializeNullable(dec, ctx, type)
    end
```

Walkthrough: `DefaultSerdeRegistry.findDeserializer` (`DefaultSerdeRegistry.java:268`) treats generated serdes as *specific* — a new instance is created per `createSpecific`, with nested serdes resolved in its constructor. Generated deserializers are skipped by the registry when a `SerdeDeserializationPreInstantiateCallback` bean exists. Separately, `DeserializationConfiguration.disableGeneratedDeserializer()` (and `SerializationConfiguration.disableGeneratedSerializer()`) turn into the format feature `DISABLE_GENERATED_DESERIALIZER` / its serializer counterpart (`DeserializationConfiguration.java:307`), which makes generated serdes fall back to the runtime serde; where exactly generated code checks the feature was not traced here. Without a dedicated bean the registry returns the shared `ObjectDeserializer`, whose `createSpecific` chooses a runtime implementation from the introspection (`ObjectDeserializer.java:195-238`). Errors are wrapped by `ErrorCatchingDeserializer`, producing `SerdeException` with a property path.

## 4. Static access: `ObjectMapper.getDefault()`

```mermaid
sequenceDiagram
    participant caller as Non-DI code
    participant om as ObjectMapper
    participant oms as ObjectMappers
    participant ac as Reduced ApplicationContext

    caller->>om: getDefault()
    om->>oms: resolveDefault()
    alt first call
        oms->>ac: build with bean predicate io.micronaut.serde, io.micronaut.aop, io.micronaut.runtime.context.env
        oms->>ac: start
        ac-->>oms: ObjectMapper bean
        oms->>oms: cache in volatile field
    end
    oms-->>caller: ObjectMapper
```

Walkthrough (`ObjectMappers.java:63-90`, `205-225`): the context disables events, eager beans, package and cloud deduction and default property sources. `ObjectMapper.create(config, packages...)` builds a separate context including the given packages and returns a `CloseableObjectMapper` that closes it. `SerdeJsonMapperSupplier` routes Micronaut Core's `JsonMapper` SPI lookup to this default mapper.
