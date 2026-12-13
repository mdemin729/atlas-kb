---
title: Kotlin KSP example (doc-examples/example-kotlin-ksp)
summary: Runnable Kotlin/KSP application showing @Serdeable data classes, custom Serde, PropertyFilter, @SerdeImport mixins, nullability and OpenAPI polymorphism; Kotlin types use runtime serdes, not generated ones.
order: 60
sources:
  - doc-examples/example-kotlin-ksp/build.gradle.kts
  - doc-examples/example-kotlin-ksp/src/main/kotlin
  - doc-examples/example-kotlin-ksp/src/test/kotlin
---

# Kotlin KSP example (doc-examples/example-kotlin-ksp)

A small Micronaut application (netty runtime, JUnit 5) that documents and tests how Micronaut Serialization behaves for Kotlin code processed by KSP. It is included in the build as `doc-examples:example-kotlin-ksp` (`settings.gradle.kts`). A sibling `doc-examples:example-kotlin` module exists; it was not read for this page.

## Build

`doc-examples/example-kotlin-ksp/build.gradle.kts` applies `com.google.devtools.ksp`, `io.micronaut.build.internal.serde-examples` and `io.micronaut.build.internal.kotlin-ksp`. Dependencies:

| Configuration | Artifact | Why |
|---|---|---|
| `ksp` | `projects.micronautSerdeProcessor` | Runs the [annotation processor](serde-processor.md) under KSP. |
| `ksp` | `libs.micronaut.sourcegen.generator.kotlin` | A Kotlin Sourcegen backend. A comment in the build says it generates serializers as Kotlin sources, but see the next section. |
| `implementation` | `projects.micronautSerdeJackson`, `micronaut-http-client` | JSON mapper and HTTP client for the controller test. |
| `testImplementation` | `projects.micronautSerdeSupport`, junit5, params | Tests reach into `serde-support` internals. |

## Kotlin types use the runtime serdes

`SerdeSourceGenVisitor.start` sets its `sourceGenerator` to `null` when `visitorContext.getLanguage() == KOTLIN` (`serde-processor/src/main/java/io/micronaut/serde/processor/sourcegen/SerdeSourceGenVisitor.java:86`), because the generated serdes are modeled on Java source and are not valid Kotlin. So in this module the annotation mapping still runs (`SerdeAnnotationVisitor`), but serde classes are not generated and `DefaultSerdeRegistry` falls back to the runtime object serdes. Two tests make that visible:

- `doc-examples/example-kotlin-ksp/src/test/kotlin/example/resources/ResourcesTest.kt` states in its KDoc that the Kotlin types compile with a Kotlin Sourcegen backend on the KSP classpath and are serialized by the runtime serdes.
- `doc-examples/example-kotlin-ksp/src/test/kotlin/io/micronaut/serde/support/deserializers/TestDeserializersTypes.kt` asserts that the deserializer for the data class `NonNullDto` (after unwrapping `ErrorCatchingDeserializer`) is a `SimpleRecordLikeObjectDeserializer` from `serde-support`.

## What the sources demonstrate

| Files (`src/main/kotlin/example/...`) | Feature |
|---|---|
| `Application.kt` | `main` starting Micronaut with `packages("example")`; class `Serdes` annotated `@SerdeImport(value = Product::class, mixin = ProductMixin::class)`. |
| `Product.kt`, `ProductMixin.kt` | A mixin interface carries `@get:JsonProperty("p_name")` and `@get:JsonProperty("p_quantity")` for a type the project does not annotate. |
| `PointSerde.kt`, `ReversePointSerde.kt`, `Point.kt` | A hand-written `@Singleton class PointSerde : Serde<Point>` that reads and writes a point as a two-element array via `decoder.decodeArray()` / `encoder.encodeArray(type)`. |
| `Person.kt`, `PersonFilter.kt` | `@JsonFilter("person-filter")` on a data class; `@Named("person-filter") PropertyFilter` includes `name` only when `preferredName` is null, and `preferredName` only when it is not. |
| `NonNullDto.kt`, `NullDto.kt`, `NullPropertyDto.kt`, `Params.kt` | Kotlin nullability and default values: `Params` defaults (`stringDefault`, `boolDefault`, `longDefault`) are applied when absent (`DefaultsTest`); a non-null `Long` constructor parameter set to JSON `null` fails with `SerdeException` when `micronaut.serde.deserialization.fail-on-null-for-primitives=true` (`SerdeNullableFailOnMissingTest`), while `{}` yields `0`. |
| `Book.kt`, `Feature.kt`, `Location.kt`, `Place.kt` | Basic annotated types covered by `BookTest`, `LocationTest`, `PlaceTest`. |
| `resources/` (`EntityResource`, `CollectionResource`, `BookPage`, `Author`, `Book`) | Generic wrappers using `@JsonCreator` with `@param:JsonUnwrapped @get:JsonUnwrapped val content: T`; `ResourcesTest` checks that `EntityResource<Author>` flattens to the author's fields and round-trips through `Argument.of(EntityResource::class.java, Author::class.java)`. |
| `openapi/test/api`, `openapi/test/model` | Output shaped like the Micronaut OpenAPI Kotlin generator (`@Generated("io.micronaut.openapi.generator.KotlinMicronautServerCodegen")`): `Animal` with `@JsonTypeInfo(use = NAME, property = "class", visible = true)` and `@JsonSubTypes` for `Bird`, `Mammal`, `Reptile`; `RequestBodyApiImpl` is a `@Controller` echoing the `Animal`. `RequestBodyControllerTest` posts through it. |

## Using it

- Treat it as the reference for Kotlin behaviour; changes to nullability, defaults or Kotlin-specific processing in `serde-processor` or `serde-support` should keep these tests green.
- Because KSP output here is not generated serde code, a regression in generated Java serdes would not show up in this module.
- Run it with the module's Gradle test task (`:doc-examples:example-kotlin-ksp:test`); the exact CI invocation was not determined.

See [Annotation processor](serde-processor.md) and [Serde core](serde-core.md).
