---
title: Micronaut SourceGen
summary: Compile-time code generation library for Micronaut — a language-neutral model rendered as Java/Kotlin source or bytecode, plus @Builder, @Wither, @ToString and similar annotation processors.
order: 0
sources:
  - README.md
  - settings.gradle.kts
  - gradle.properties
  - src/main/docs/guide/introduction.adoc
  - src/main/docs/guide/generators.adoc
---

# Micronaut SourceGen

Micronaut SourceGen (`micronaut-projects/micronaut-sourcegen`, version 2.2.4, Maven group `io.micronaut.sourcegen`) is a **compile-time library** for generating code from Micronaut annotation processors. It provides a language-neutral API, `io.micronaut.sourcegen.model`, for describing classes, records, interfaces, enums and annotations, down to the statements and expressions in their method bodies. Interchangeable backends then turn those descriptions into Java source (through a maintained fork of JavaPoet), Kotlin source (through KotlinPoet, for KAPT and KSP), or `.class` files directly (through ASM or the JDK 25 ClassFile API).

On top of that API the project ships ready-made annotation processors that applications use directly: `@Builder`, `@SuperBuilder`, `@StagedBuilder` (with `@Singular`), `@Wither` for records, `@ToString`, `@EqualsAndHashCode` and `@Delegate`. Generator authors, such as other Micronaut modules or custom processors, write their own `TypeElementVisitor`s against the model. Those visitors then work unchanged for Java and Kotlin compilations.

Nothing runs in a deployed application apart from the annotation classes. All logic executes inside javac, KAPT or KSP, hosted by Micronaut's `micronaut-inject-java` / `micronaut-inject-kotlin` visitor infrastructure.

**Main technologies:** Java 17+ (built on JDK 25, emits Java 17 bytecode), Kotlin, Gradle with Micronaut build plugins, Micronaut core processor 5.x, forked JavaPoet, KotlinPoet 2.x, ASM 9, JDK `java.lang.classfile` and `javax.tools`, JUnit, Error Prone/NullAway, GitHub Actions.

```mermaid
flowchart LR
    app["Application or Micronaut module<br/>annotated sources"]
    custom["Custom generator<br/>TypeElementVisitor"]
    subgraph sg["Micronaut SourceGen (in the compiler)"]
        visitors["Built-in visitors<br/>@Builder, @Wither, ..."]
        model["sourcegen-model"]
        backends["Backends: JavaPoet, KotlinPoet,<br/>ASM, JDK ClassFile"]
    end
    host["micronaut-inject-java / -kotlin"]
    out["Generated .java / .kt / .class"]
    app --> host
    custom --> model
    host --> visitors
    host --> custom
    visitors --> model
    model --> backends
    backends --> out
```

## Pages

- [Architecture](architecture.md) — C4-style view of micronaut-sourcegen: compile-time context, the 12 published modules and their dependencies, the model/backend split, key design decisions, and the directory map.
- [Interfaces](interfaces.md) — What micronaut-sourcegen publishes (io.micronaut.sourcegen Maven artifacts, annotations, model and SPI, processor options) and what it consumes (Micronaut core processor, KotlinPoet, ASM, JDK javac).
- [Language-neutral model (sourcegen-model)](components/model.md) — The io.micronaut.sourcegen.model API (ObjectDef, ClassDef, TypeDef, ExpressionDef, StatementDef) that generators build and every backend renders.
- [Annotations and built-in visitors](components/annotations-and-visitors.md) — The @Builder, @SuperBuilder, @StagedBuilder, @Wither, @ToString, @EqualsAndHashCode, @Delegate annotations, the TypeElementVisitors that implement them, and the SourceGenerator SPI.
- [Source generators (Java, Groovy, Kotlin)](components/source-generators.md) — The source-emitting backends: JavaPoetSourceGenerator with the forked io.micronaut.sourcegen.javapoet package, GroovyPoetSourceGenerator, and KotlinPoetSourceGenerator for KAPT/KSP.
- [Bytecode backends (ASM and JDK ClassFile)](components/bytecode-backends.md) — How ObjectDefs become .class files directly: the ASM ByteCodeWriter, the JDK 25 ClassFile writer with its in-memory javac fallback, shared core utilities, and the writer TCK.
- [Runtime flows](flows.md) — Sequence diagrams of what happens at compile time: a @Builder processed by the Java source backend, the JDK bytecode backend with its source fallback, and round postponement.
- [Development, testing and release](development.md) — Gradle build layout, convention plugins, JDK 25 toolchain, the per-backend test suites sharing test-suite-tck, static analysis (NullAway, Checkstyle, Sonar), and the GitHub Actions CI/release workflows.
- [Glossary](glossary.md) — Project-specific terms: ObjectDef, backend, SourceGenerator, TypeElementVisitor, ISOLATING, round postponement, source fallback, bridge method, TCK, @GeneratedSource.
