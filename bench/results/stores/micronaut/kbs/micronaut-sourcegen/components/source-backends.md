---
title: Source backends (Java, Groovy, Kotlin)
summary: The SourceGenerator SPI and its JavaPoet, Groovy and KotlinPoet implementations that render the model as source text.
order: 30
sources:
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerator.java
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerators.java
  - sourcegen-generator-java/src/main/java/io/micronaut/sourcegen/JavaPoetSourceGenerator.java
  - sourcegen-generator-kotlin/src/main/kotlin/io/micronaut/sourcegen/KotlinPoetSourceGenerator.kt
  - sourcegen-generator-java/build.gradle.kts
---

# Source backends

## The SPI

`SourceGenerator` (`sourcegen-generator/.../SourceGenerator.java`) has:

- `getLanguage()` returning a `VisitorContext.Language`.
- `write(ObjectDef, Writer)` which renders text.
- `write(ObjectDef, VisitorContext, [boolean markAsGenerated,] Element...)` which opens a file with `context.visitGeneratedSourceFile(package, simpleName, originatingElements)` and writes into it; failures become `ProcessingException`.

`SourceGenerators.getAll()` loads implementations once via `SoftServiceLoader` (cached statically); `findByLanguage` picks any match.

## Implementations

| Class | Module | Language | Notes |
|---|---|---|---|
| `JavaPoetSourceGenerator` | `sourcegen-generator-java` | `JAVA` | Sealed; `switch` over `ClassDef`, `RecordDef`, `InterfaceDef`, `EnumDef`, `AnnotationObjectDef`. Uses the forked JavaPoet in `io.micronaut.sourcegen.javapoet`. |
| `GroovyPoetSourceGenerator` | `sourcegen-generator-java` | `GROOVY` | Permitted subclass reusing Java output. |
| `KotlinPoetSourceGenerator` | `sourcegen-generator-kotlin` | `KOTLIN` | Uses `com.squareup:kotlinpoet` and `kotlinpoet-javapoet`; writes `.kt` via `FileSpec`. Annotation members become constructor properties. |

Registration is through `META-INF/services/io.micronaut.sourcegen.generator.SourceGenerator` in each module. Tests of the Java backend use google compile-testing, Truth, jimfs and Mockito (JUnit 6 per `micronautBuild.testFramework`).

## Gotcha

The bytecode backends also claim `Language.JAVA`; never combine them with `sourcegen-generator-java` on one processor path (see [Bytecode backends](bytecode-backends.md)).
