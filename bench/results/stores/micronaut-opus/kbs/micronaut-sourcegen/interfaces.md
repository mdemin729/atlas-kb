---
title: Interfaces
summary: What micronaut-sourcegen publishes (io.micronaut.sourcegen Maven artifacts, annotations, model and SPI, processor options) and what it consumes (Micronaut core processor, KotlinPoet, ASM, JDK javac).
order: 20
sources:
  - settings.gradle.kts
  - gradle.properties
  - gradle/libs.versions.toml
  - sourcegen-generator/build.gradle.kts
  - sourcegen-generator-kotlin/build.gradle.kts
  - sourcegen-bytecode-writer/build.gradle.kts
  - sourcegen-model/build.gradle.kts
  - sourcegen-generator/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor
  - sourcegen-generator-bytecode-jdk/src/main/java/io/micronaut/sourcegen/generator/bytecode/jdk/ByteCodeGenerator.java
  - buildSrc/src/main/groovy/io.micronaut.build.internal.sourcegen-module.gradle
provides:
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-annotations"
    note: Annotations @Builder, @SuperBuilder, @StagedBuilder, @Singular, @Wither, @ToString, @EqualsAndHashCode, @Delegate, @GeneratedSource
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-model"
    note: Language-neutral code model io.micronaut.sourcegen.model
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator"
    note: SourceGenerator SPI, SourceGenerators registry and built-in TypeElementVisitors
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-java"
    note: Java source backend and forked JavaPoet (io.micronaut.sourcegen.javapoet)
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-kotlin"
    note: Kotlin source backend for KAPT and KSP
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-bytecode"
    note: ASM bytecode backend for annotation processing
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-generator-bytecode-jdk"
    note: JDK 25 ClassFile bytecode backend for annotation processing
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer"
    note: ASM ByteCodeWriter, ObjectDef to byte[]
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer-core"
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer-jdk"
    note: JDK 25 ByteCodeWriter, ObjectDef to byte[]
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer-tck"
    note: Abstract JUnit TCK for bytecode writers
  - kind: package
    name: "io.micronaut.sourcegen:micronaut-sourcegen-bom"
consumes:
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
    note: api of sourcegen-generator; compileOnly elsewhere
  - kind: package
    name: "io.micronaut:micronaut-core"
    note: Introspected and other core annotations
  - kind: package
    name: "com.squareup:kotlinpoet"
  - kind: package
    name: "com.squareup:kotlinpoet-javapoet"
  - kind: package
    name: "org.ow2.asm:asm"
  - kind: package
    name: "org.ow2.asm:asm-commons"
  - kind: package
    name: "org.ow2.asm:asm-tree"
  - kind: package
    name: "org.ow2.asm:asm-util"
  - kind: package
    name: "org.jspecify:jspecify"
    note: nullness annotations used across the API
---

# Interfaces

Micronaut SourceGen is a library, so everything that crosses its boundary is a Maven artifact, a Java/Kotlin API, a `ServiceLoader` contract or an annotation-processor option. There are no HTTP endpoints, topics, data stores or CLIs.

Artifact coordinates come from `projectGroup=io.micronaut.sourcegen` (`gradle.properties:2`) and the Micronaut build convention of prefixing module names with `micronaut-`. This is confirmed by `parentModuleId = "io.micronaut.sourcegen:micronaut-sourcegen-annotations"` in `buildSrc/src/main/groovy/io.micronaut.build.internal.sourcegen-module.gradle:11`, by the README badge for `micronaut-sourcegen-bom` and by `io.micronaut.sourcegen:micronaut-sourcegen-model` in `src/main/docs/guide/generators.adoc:11`.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.sourcegen:micronaut-sourcegen-annotations` | Application compile-classpath annotations | `sourcegen-annotations/src/main/java/io/micronaut/sourcegen/annotations/` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-model` | `io.micronaut.sourcegen.model` (`ObjectDef`, `ClassDef`, `TypeDef`, `ExpressionDef`, …) | `sourcegen-model/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-generator` | `io.micronaut.sourcegen.generator.SourceGenerator`, `SourceGenerators`, built-in visitors | `sourcegen-generator/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-generator-java` | `JavaPoetSourceGenerator`, `GroovyPoetSourceGenerator`, `io.micronaut.sourcegen.javapoet.*` | `sourcegen-generator-java/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-generator-kotlin` | `KotlinPoetSourceGenerator` | `sourcegen-generator-kotlin/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-generator-bytecode` | ASM `ByteCodeGenerator` | `sourcegen-generator-bytecode/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-generator-bytecode-jdk` | JDK `ByteCodeGenerator`; Java 25 toolchain | `sourcegen-generator-bytecode-jdk/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer` | `io.micronaut.sourcegen.bytecode.ByteCodeWriter` | `sourcegen-bytecode-writer/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer-core` | `io.micronaut.sourcegen.bytecode.core.*` | `sourcegen-bytecode-writer-core/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer-jdk` | `io.micronaut.sourcegen.bytecode.jdk.ByteCodeWriter`, `CompilationTypes` | `sourcegen-bytecode-writer-jdk/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-bytecode-writer-tck` | `io.micronaut.sourcegen.bytecode.tck.ByteCodeWriterTck` | `sourcegen-bytecode-writer-tck/build.gradle.kts` |
| package | `io.micronaut.sourcegen:micronaut-sourcegen-bom` | BOM | `sourcegen-bom/build.gradle.kts` |
| other (SPI) | `io.micronaut.sourcegen.generator.SourceGenerator` | ServiceLoader contract; implementations: `JavaPoetSourceGenerator`, `GroovyPoetSourceGenerator`, `KotlinPoetSourceGenerator`, two `ByteCodeGenerator`s | `META-INF/services/io.micronaut.sourcegen.generator.SourceGenerator` in each backend module |
| other (SPI impl) | `io.micronaut.inject.visitor.TypeElementVisitor` | Registers `BuilderAnnotationVisitor`, `WitherAnnotationVisitor`, `SuperBuilderAnnotationVisitor`, `StagedBuilderAnnotationVisitor`, `ObjectAnnotationVisitor`, `DelegateAnnotationVisitor` | `sourcegen-generator/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor` |
| other (processor option) | `micronaut.sourcegen.bytecode.jdk.sourcepath` | Extra source roots for the JDK backend's javac fallback | `sourcegen-generator-bytecode-jdk/.../ByteCodeGenerator.java:57` |
| other (processor option) | `micronaut.sourcegen.bytecode.jdk.classpath` | Compilation class path for the JDK backend | `sourcegen-generator-bytecode-jdk/.../ByteCodeGenerator.java:65` |
| other (generated output) | `<Type>Builder`, `Abstract<Type>SuperBuilder`, `<Type>SuperBuilder`, `<Type>StagedBuilder`, `<Record>Wither`, `<Type>Object`, `<Type>Delegate` | Generated types in the annotated type's package | see [Annotations and visitors](components/annotations-and-visitors.md) |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-core-processor` | `api` in `sourcegen-generator` (excluding `org.yaml`); `compileOnly` in model and writers. Supplies `TypeElementVisitor`, `VisitorContext`, `ClassElement`, `ProcessingException`, `SoftServiceLoader` | `sourcegen-generator/build.gradle.kts:7-10`, `sourcegen-model/build.gradle.kts:8` |
| package | `io.micronaut:micronaut-core` | `io.micronaut.core.annotation.Introspected`, `@Experimental`, `@Internal` used in annotations and API. How it reaches `sourcegen-annotations` (no explicit dependency in its build file) is not determined; presumably via the Micronaut module convention plugin | `sourcegen-annotations/src/main/java/io/micronaut/sourcegen/annotations/Builder.java:18` |
| package | `com.squareup:kotlinpoet` | 2.3.0 | `sourcegen-generator-kotlin/build.gradle.kts:8`, `gradle/libs.versions.toml:2` |
| package | `com.squareup:kotlinpoet-javapoet` | 2.2.0 | `sourcegen-generator-kotlin/build.gradle.kts:9` |
| package | `org.ow2.asm:asm`, `asm-commons`, `asm-tree`, `asm-util` | 9.10.1; ASM writer only (`asm` also used by the TCK). Excluded from the JDK modules | `sourcegen-bytecode-writer/build.gradle.kts:14-17` |
| package | `org.jspecify:jspecify` | `@Nullable`/`@NonNull`/`@NullMarked` across all modules. Comes in transitively, no explicit declaration found | e.g. `sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerators.java:19` |
| runtime host | Micronaut `micronaut-inject-java` / `micronaut-inject-kotlin` | Hosts the visitors at compile time; on the *consumer's* processor path, not a dependency of the library | `test-suite-bytecode/build.gradle.kts:16`, `test-suite-kotlin/build.gradle.kts:8` |
| platform | JDK 25 `java.lang.classfile` and `javax.tools.JavaCompiler` | Required by the `-jdk` modules; a full JDK including javac | `sourcegen-bytecode-writer-jdk/src/main/java/io/micronaut/sourcegen/bytecode/jdk/ByteCodeWriter.java:380-383` |

Build-only and test-only dependencies (Error Prone, NullAway, Google compile-testing, Truth, Jimfs, the IntelliJ decompiler, the Micronaut data/validation processors used in test suites) are left out of the lists above; see [Development](development.md).
