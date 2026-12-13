---
title: Architecture
summary: Module layout of micronaut-sourcegen, how the language-neutral model, SourceGenerator backends and annotation visitors depend on each other, and the design decisions behind them.
order: 10
sources:
  - settings.gradle.kts
  - sourcegen-generator/build.gradle.kts
  - sourcegen-bytecode-writer/build.gradle.kts
  - sourcegen-bytecode-writer-jdk/build.gradle.kts
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/SourceGenerators.java
  - sourcegen-generator/src/main/java/io/micronaut/sourcegen/generator/AbstractByteCodeGenerator.java
---

# Architecture

## Context

Micronaut SourceGen is a **compile-time library**, not a service. It runs inside the Micronaut annotation-processing pipeline (`TypeElementVisitor` for javac annotation processing and for KSP) of another project's build. Authors of Micronaut modules (or users with custom generators) describe a type once with the `io.micronaut.sourcegen.model` DSL and SourceGen renders it as Java source, Kotlin source, Groovy-compatible source, or a `.class` file.

```mermaid
flowchart LR
    dev["Module author / app developer"]
    subgraph build["Consumer build (javac or KSP)"]
        mnproc["micronaut-core-processor<br/>TypeElementVisitor + VisitorContext"]
        sg["micronaut-sourcegen"]
    end
    out["Generated .java / .kt / .class"]
    dev -->|"annotates classes, writes visitors"| mnproc
    mnproc -->|"invokes visitors"| sg
    sg -->|"visitGeneratedSourceFile / visitClass"| out
    sg -->|"JavaPoet fork, KotlinPoet, ASM, JDK ClassFile API"| sg
```

## Modules

```mermaid
flowchart TD
    ann["sourcegen-annotations<br/>Builder, Wither, ToString ..."]
    model["sourcegen-model<br/>ObjectDef / TypeDef / ExpressionDef / StatementDef"]
    gen["sourcegen-generator<br/>SourceGenerator SPI + built-in visitors"]
    gjava["sourcegen-generator-java<br/>JavaPoetSourceGenerator (forked JavaPoet)"]
    gkt["sourcegen-generator-kotlin<br/>KotlinPoetSourceGenerator"]
    gbc["sourcegen-generator-bytecode<br/>ByteCodeGenerator (ASM)"]
    gbcjdk["sourcegen-generator-bytecode-jdk<br/>ByteCodeGenerator (JDK 25)"]
    bw["sourcegen-bytecode-writer<br/>ASM ByteCodeWriter"]
    bwcore["sourcegen-bytecode-writer-core"]
    bwjdk["sourcegen-bytecode-writer-jdk"]
    tck["sourcegen-bytecode-writer-tck"]
    model --> ann
    gen --> model
    gen --> ann
    gjava --> gen
    gkt --> gen
    gbc --> bw
    gbc --> gen
    bw --> model
    bw --> bwcore
    bwjdk --> model
    bwjdk --> bwcore
    gbcjdk --> bwjdk
    gbcjdk --> gjava
```

(Edges are Gradle dependencies; `gen --> ann` and `model --> ann` are `implementation`. `sourcegen-generator-bytecode`'s dependencies were not read directly; it calls `sourcegen-bytecode-writer`'s `ByteCodeWriter`.)

| Module | Role |
|---|---|
| `sourcegen-annotations` | Annotations that trigger built-in generators, plus `GeneratedSource` marker. See [Annotation visitors](components/annotation-visitors.md). |
| `sourcegen-model` | Language-neutral DSL records and builders. See [Model](components/model.md). |
| `sourcegen-generator` | `SourceGenerator` SPI, `SourceGenerators` lookup, `AbstractByteCodeGenerator`, six `TypeElementVisitor`s. |
| `sourcegen-generator-java` | Java (and Groovy) source backend with a forked JavaPoet in `io.micronaut.sourcegen.javapoet`. |
| `sourcegen-generator-kotlin` | Kotlin source backend using KotlinPoet. |
| `sourcegen-generator-bytecode`, `-bytecode-jdk` | Backends writing class files. See [Bytecode backends](components/bytecode-backends.md). |
| `sourcegen-bytecode-writer*` | The writers behind those backends; `-tck` is a shared test kit. |
| `sourcegen-bom` | Bill of materials for the published artifacts. |
| `test-suite-*` | Integration suites; `test-suite-custom-generators` holds example visitors reused as fixtures by backend tests. |

## Key design decisions

- **Model once, many backends.** All generators build `ObjectDef` trees; backends are discovered through `META-INF/services/io.micronaut.sourcegen.generator.SourceGenerator` (`SoftServiceLoader` in `SourceGenerators.getAll()`), and selected by `VisitorContext.Language` via `SourceGenerators.findByLanguage`.
- **One effective backend per language.** Both the JavaPoet and bytecode backends report `Language.JAVA`; `findByLanguage` uses `findAny()`, so putting both on one processor path is undefined. Groovy reuses the Java generator (`GroovyPoetSourceGenerator`).
- **Forked JavaPoet.** The `javapoet` package inside `sourcegen-generator-java` is excluded from checkstyle and spotless (`sourcegen-generator-java/build.gradle.kts`).
- **Compile-time only dependency on Micronaut processor.** The model uses `compileOnly(mn.micronaut.core.processor)` and excludes `io.micronaut.sourcegen` from it to avoid cycles with Micronaut core's own use of SourceGen.
- **Two bytecode paths.** ASM-based writer (Java 17 target class files via `V17`) and a JDK 25 ClassFile API writer with a Java-source fallback; the latter requires JDK 25 toolchain and has binary-compatibility checks disabled.
- **Postponement.** `SourceGenerators.handleFatalException` lets visitors defer to the next annotation round when a `PostponeToNextRoundException` occurs (matched by simple class name).
- **Generated marker.** Since 2.2.4 `SourceGenerator.write(..., markAsGenerated, ...)` applies `@GeneratedSource` by default.

## Directory layout

| Path | Content |
|---|---|
| `sourcegen-*/` | Published modules (each `src/main/java` or `src/main/kotlin`). |
| `test-suite-*/` | Test-only projects; `test-suite-groovy` is commented out in `settings.gradle.kts`. |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.sourcegen-{base,module,nullaway,testsuite}`. |
| `src/main/docs/guide/` | Asciidoc user guide. |
| `.agents/skills/` | Agent skill docs (incl. `micronaut-sourcegen/SKILL.md` usage guidance). |
| `.github/workflows/` | CI, release, snapshot publishing. |
