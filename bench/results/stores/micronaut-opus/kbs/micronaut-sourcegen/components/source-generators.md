---
title: Source generators (Java, Groovy, Kotlin)
summary: The source-emitting backends — JavaPoetSourceGenerator with the forked io.micronaut.sourcegen.javapoet package, GroovyPoetSourceGenerator, and KotlinPoetSourceGenerator for KAPT/KSP.
order: 60
sources:
  - sourcegen-generator-java/build.gradle.kts
  - sourcegen-generator-java/src/main/java/io/micronaut/sourcegen/JavaPoetSourceGenerator.java
  - sourcegen-generator-java/src/main/java/io/micronaut/sourcegen/GroovyPoetSourceGenerator.java
  - sourcegen-generator-java/src/main/java/io/micronaut/sourcegen/javapoet
  - sourcegen-generator-kotlin/build.gradle.kts
  - sourcegen-generator-kotlin/src/main/kotlin/io/micronaut/sourcegen/KotlinPoetSourceGenerator.kt
  - src/main/docs/guide/gettingStarted.adoc
  - src/main/docs/guide/introduction.adoc
---

# Source generators (Java, Groovy, Kotlin)

These backends implement `io.micronaut.sourcegen.generator.SourceGenerator` (see [Annotations and built-in visitors](annotations-and-visitors.md)) by rendering an `ObjectDef` ([model](model.md)) as source text. The compiler then compiles that text in a later annotation-processing round.

| Module / artifact | Class | `getLanguage()` | Rendering library | Service file |
|---|---|---|---|---|
| `sourcegen-generator-java` / `micronaut-sourcegen-generator-java` | `io.micronaut.sourcegen.JavaPoetSourceGenerator` | `JAVA` | forked JavaPoet (`io.micronaut.sourcegen.javapoet`) | `sourcegen-generator-java/src/main/resources/META-INF/services/io.micronaut.sourcegen.generator.SourceGenerator` |
| same | `io.micronaut.sourcegen.GroovyPoetSourceGenerator` | `GROOVY` | same as Java (subclass) | same file |
| `sourcegen-generator-kotlin` / `micronaut-sourcegen-generator-kotlin` | `io.micronaut.sourcegen.KotlinPoetSourceGenerator` | `KOTLIN` | `com.squareup:kotlinpoet`, `com.squareup:kotlinpoet-javapoet` | `sourcegen-generator-kotlin/src/main/resources/META-INF/services/io.micronaut.sourcegen.generator.SourceGenerator` |

Both modules depend on `sourcegen-generator` (`implementation`), so adding one of them to `annotationProcessor`, `kapt` or `ksp` brings in the built-in visitors as well. That is the setup the Quick Start describes (`src/main/docs/guide/gettingStarted.adoc`).

## JavaPoetSourceGenerator

`JavaPoetSourceGenerator` (`JavaPoetSourceGenerator.java:84`) is a `sealed` class permitting only `GroovyPoetSourceGenerator`. `write(ObjectDef, Writer)` switches over the five `ObjectDef` kinds (line 94) and builds a `TypeSpec` for each, then a `JavaFile` written to the `Writer`. Statements and expressions become `CodeBlock`s. A few behaviours worth knowing:

- For an `InterfaceDef`, every `PropertyDef` is rendered as a private field plus `get<Name>`/`set<Name>` declarations (lines 121-148).
- Caught exceptions use a generated variable name `$exception` (`EXCEPTION_NAME`, line 85).
- The class is public (marked `@Internal`) and is used directly by other modules: the JDK bytecode backend reuses it to render fallback source (see [Bytecode backends](bytecode-backends.md)).

### The JavaPoet fork

`io.micronaut.sourcegen.javapoet` holds a copy of Square's JavaPoet (`TypeSpec`, `MethodSpec`, `CodeBlock`, `JavaFile`, `CodeWriter`, `ClassName`, …). The guide explains why: upstream JavaPoet is no longer developed, and the fork adds Java 17+ constructs such as records (`TypeSpec.recordBuilder`, `TypeSpec.java:157`). The fork is public API: generator authors who only need Java may use it directly (`src/main/docs/guide/generators.adoc:1`).

The fork is kept close to the upstream code style. It is excluded from Checkstyle and Spotless (`sourcegen-generator-java/build.gradle.kts:24-32`) and marked `@NullUnmarked` so NullAway does not check it (`sourcegen-generator-java/src/main/java/io/micronaut/sourcegen/javapoet/package-info.java:19`).

### GroovyPoetSourceGenerator

This subclass (`GroovyPoetSourceGenerator.java:28`) only changes `getLanguage()` to `GROOVY` and emits Java source for Groovy compilations. The introduction says Groovy is **not** supported, because Groovy lacks APIs to add generated sources to the current compilation and to run multiple processing rounds (`src/main/docs/guide/introduction.adoc:11`). `test-suite-groovy` is commented out in `settings.gradle.kts:30`.

## KotlinPoetSourceGenerator

`KotlinPoetSourceGenerator` (`KotlinPoetSourceGenerator.kt:53`) writes Kotlin source with KotlinPoet `FileSpec`/`TypeSpec`. It converts Java-centric model concepts to Kotlin idioms, for example:

- Static fields and methods go into a `companion object`. The `static` modifier is removed with `stripStatic`.
- An `AnnotationObjectDef` becomes a Kotlin annotation class whose members are primary-constructor properties, with defaults as parameter defaults (lines 95-133).
- An interface annotated with `@FunctionalInterface` becomes a `fun interface` (line 159).
- `kotlinpoet-javapoet` (`toKClassName`, `toKTypeName`) bridges Java type names. The file opts in to `KotlinPoetJavaPoetPreview`.

The same generator serves KAPT and KSP: the language reported by Micronaut's Kotlin visitor context is `KOTLIN` in both cases. `test-suite-kotlin` exercises the KSP path (`test-suite-kotlin/build.gradle.kts`).

## Choosing a backend

| Build | Put on processor path |
|---|---|
| Java, generate source | `micronaut-sourcegen-generator-java` |
| Java, generate bytecode with ASM | `micronaut-sourcegen-generator-bytecode` |
| Java, generate bytecode with JDK 25 ClassFile API | `micronaut-sourcegen-generator-bytecode-jdk` |
| Kotlin (KAPT or KSP) | `micronaut-sourcegen-generator-kotlin` |

The three Java options all report `Language.JAVA`, and `SourceGenerators.findByLanguage` picks any one of them. Put exactly one of them on a Java processor path.
