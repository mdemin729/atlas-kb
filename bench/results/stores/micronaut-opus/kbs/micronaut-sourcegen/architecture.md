---
title: Architecture
summary: C4-style view of micronaut-sourcegen — compile-time context, the 12 published modules and their dependencies, the model/backend split, key design decisions, and the directory map.
order: 10
sources:
  - settings.gradle.kts
  - sourcegen-model/build.gradle.kts
  - sourcegen-generator/build.gradle.kts
  - sourcegen-generator-java/build.gradle.kts
  - sourcegen-generator-kotlin/build.gradle.kts
  - sourcegen-generator-bytecode/build.gradle.kts
  - sourcegen-generator-bytecode-jdk/build.gradle.kts
  - sourcegen-bytecode-writer/build.gradle.kts
  - sourcegen-bytecode-writer-core/build.gradle.kts
  - sourcegen-bytecode-writer-jdk/build.gradle.kts
  - sourcegen-bytecode-writer-tck/build.gradle.kts
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerators.java
  - src/main/docs/guide/generators.adoc
---

# Architecture

## Context

Micronaut SourceGen is a **compile-time library**. It has no server, no storage and no network traffic. Its code runs inside the Java or Kotlin compiler of another project, loaded by Micronaut's annotation-processing infrastructure, and writes new types into that compilation.

```mermaid
flowchart TB
    appDev["Application developer<br/>annotates types with @Builder, @Wither, ..."]
    genAuthor["Generator author<br/>Micronaut modules, custom processors"]
    subgraph compiler["Consumer's compiler: javac, KAPT or KSP"]
        inject["Micronaut inject-java / inject-kotlin<br/>TypeElementVisitor host"]
        sourcegen["Micronaut SourceGen<br/>visitors, model, backends"]
    end
    javapoet["Forked JavaPoet<br/>in repo"]
    kotlinpoet["KotlinPoet<br/>com.squareup"]
    asm["ASM<br/>org.ow2.asm"]
    jdk["JDK 25 ClassFile API and javac"]
    output["Generated .java, .kt or .class files"]
    appDev -->|"annotations"| inject
    genAuthor -->|"TypeElementVisitor using model API"| inject
    inject -->|"visitClass"| sourcegen
    sourcegen --> javapoet
    sourcegen --> kotlinpoet
    sourcegen --> asm
    sourcegen --> jdk
    sourcegen -->|"VisitorContext.visitGeneratedSourceFile / visitClass"| output
```

There are two kinds of users:

1. **Application developers** use the built-in annotations from `micronaut-sourcegen-annotations` and put a backend (for example `micronaut-sourcegen-generator-java`) on the annotation-processor path.
2. **Generator authors** write their own `TypeElementVisitor`s against the language-neutral `io.micronaut.sourcegen.model` API. Their generators then work for Java and Kotlin without change. The guide documents this use case (`src/main/docs/guide/generators.adoc`). Other Micronaut modules are expected to be such consumers, but which ones is not determined from this repository.

## Containers: published modules

Every module below is a Maven artifact `io.micronaut.sourcegen:micronaut-<module-name>`. Test suites are not published.

```mermaid
flowchart BT
    annotations["sourcegen-annotations"]
    model["sourcegen-model"]
    generator["sourcegen-generator<br/>SPI and visitors"]
    genJava["sourcegen-generator-java<br/>JavaPoet fork"]
    genKotlin["sourcegen-generator-kotlin<br/>KotlinPoet"]
    writerCore["sourcegen-bytecode-writer-core"]
    writerAsm["sourcegen-bytecode-writer<br/>ASM"]
    writerJdk["sourcegen-bytecode-writer-jdk<br/>JDK 25"]
    tck["sourcegen-bytecode-writer-tck"]
    genBc["sourcegen-generator-bytecode"]
    genBcJdk["sourcegen-generator-bytecode-jdk"]
    bom["sourcegen-bom"]
    model --> annotations
    generator --> model
    generator --> annotations
    genJava --> generator
    genKotlin --> generator
    writerCore --> model
    writerAsm --> model
    writerAsm --> writerCore
    writerJdk --> writerCore
    writerJdk --> genJava
    tck --> model
    genBc --> generator
    genBc --> writerAsm
    genBcJdk --> generator
    genBcJdk --> writerJdk
    genBcJdk --> genJava
```

| Module | Role | Page |
|---|---|---|
| `sourcegen-annotations` | User-facing annotations (`@Builder`, `@Wither`, `@GeneratedSource`, …) | [Annotations and visitors](components/annotations-and-visitors.md) |
| `sourcegen-model` | Immutable language-neutral AST: `ObjectDef`, `TypeDef`, `ExpressionDef`, `StatementDef` | [Model](components/model.md) |
| `sourcegen-generator` | `SourceGenerator` SPI, `SourceGenerators` registry, `AbstractByteCodeGenerator`, built-in visitors; `api` dependency on `micronaut-core-processor` | [Annotations and visitors](components/annotations-and-visitors.md) |
| `sourcegen-generator-java` | `JavaPoetSourceGenerator`, `GroovyPoetSourceGenerator`, forked `io.micronaut.sourcegen.javapoet` | [Source generators](components/source-generators.md) |
| `sourcegen-generator-kotlin` | `KotlinPoetSourceGenerator` | [Source generators](components/source-generators.md) |
| `sourcegen-bytecode-writer-core` | ASM-free descriptor, signature, bridge and enum helpers | [Bytecode backends](components/bytecode-backends.md) |
| `sourcegen-bytecode-writer` | ASM-based `ByteCodeWriter` | [Bytecode backends](components/bytecode-backends.md) |
| `sourcegen-bytecode-writer-jdk` | JDK 25 ClassFile `ByteCodeWriter` with javac fallback | [Bytecode backends](components/bytecode-backends.md) |
| `sourcegen-bytecode-writer-tck` | Abstract `ByteCodeWriterTck` for writer implementations | [Bytecode backends](components/bytecode-backends.md) |
| `sourcegen-generator-bytecode` | `SourceGenerator` that writes `.class` files with ASM | [Bytecode backends](components/bytecode-backends.md) |
| `sourcegen-generator-bytecode-jdk` | `SourceGenerator` that writes `.class` files with the JDK writer | [Bytecode backends](components/bytecode-backends.md) |
| `sourcegen-bom` | Bill of materials for all modules | — |

## Key design decisions

### A language-neutral model between generators and output
Generators build `ObjectDef` trees and never touch JavaPoet, KotlinPoet or ASM directly. That one decision makes the same visitor work under javac, KAPT and KSP, and makes bytecode backends possible as drop-in replacements. As a result, every backend must handle every model construct. Bytecode backends are checked against the writer TCK and the shared `test-suite-tck` fixtures, so gaps show up as explicitly disabled tests.

### Backends discovered by ServiceLoader, selected by language
`SourceGenerators.getAll()` loads all `io.micronaut.sourcegen.generator.SourceGenerator` services once (`SourceGenerators.java:46-51`). `findByLanguage` returns *any* match (line 54). There is no priority, so the **build** chooses the backend: put exactly one Java backend on the processor path (`src/main/docs/guide/generators.adoc:31`).

### Forking JavaPoet
Upstream JavaPoet is unmaintained, and records and other Java 17+ constructs were needed, so the code lives in `io.micronaut.sourcegen.javapoet` and is maintained here. It is excluded from Checkstyle/Spotless and NullAway to keep it close to upstream.

### Two bytecode writers, ASM and JDK ClassFile
The ASM writer (since 1.5) works on the baseline toolchain. The JDK writer (since 2.2, `@Experimental`) needs a Java 25 toolchain and has no ASM in its runtime graph. Both emit Java 17 class files. Shared metadata logic moved into `sourcegen-bytecode-writer-core` so the JDK writer stays ASM-free. The JDK writer uses javac as a fallback for constructs it cannot lower yet, and its generator falls back to emitting source, so a build does not fail just because the direct writer is incomplete.

### Compile-only Micronaut processor dependency
`micronaut-core-processor` is `compileOnly` in `sourcegen-model` and the writers but `api` in `sourcegen-generator`. That keeps the processor off application runtime classpaths. The guide stresses that it "should NEVER be in the application classpath" (`generators.adoc:13`).

### Isolating visitors, and marking generated code
All built-in visitors are `ISOLATING`, so they work with incremental annotation processing (`test-suite-java` turns on `incremental(true)`). Since 2.2.4, every written type gets the CLASS-retained `@GeneratedSource` marker by default, which lets coverage tools skip generated code.

### Null-safety and API stability enforcement
NullAway runs at ERROR level for `io.micronaut.sourcegen` (`buildSrc/.../io.micronaut.build.internal.sourcegen-nullaway.gradle`). Binary-compatibility checks are on by default, but off for the newer `-core`, `-jdk`, `-tck`, `generator-bytecode-jdk` modules and the BOM.

## Directory layout

| Path | Contents |
|---|---|
| `sourcegen-*/` | Published modules (see table above) |
| `test-suite-java/`, `test-suite-bytecode/`, `test-suite-bytecode-jdk/`, `test-suite-kotlin/` | Annotation-processor integration suites, one per backend |
| `test-suite-tck/` | Shared fixtures and tests compiled into each Java backend suite; not a Gradle project |
| `test-suite-custom-generators/`, `test-suite-custom-generators-kotlin/`, `test-suite-custom-annotations/` | Example custom visitors and annotations used by the suites and the guide |
| `test-suite-groovy/` | Present but excluded from the build |
| `src/main/docs/guide/` | Asciidoc user guide (`toc.yml`) |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.sourcegen-*` |
| `config/` | Checkstyle config, license header |
| `gradle/libs.versions.toml` | Version catalog |
| `.github/workflows/` | CI, release, snapshot and sync workflows |

See [Development](development.md) for build and test details.
