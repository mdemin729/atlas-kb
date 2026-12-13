---
title: Micronaut SourceGen
summary: Compile-time Micronaut library offering a language-neutral model for generating Java, Kotlin, Groovy source or bytecode, plus built-in @Builder/@Wither/@ToString generators.
order: 0
sources:
  - README.md
  - settings.gradle.kts
  - gradle.properties
---

# Micronaut SourceGen

Micronaut SourceGen (`io.micronaut.sourcegen`, version 2.2.4 on this branch) exposes a language-neutral API for compile-time source generation. A generator builds `ObjectDef` trees (classes, records, interfaces, enums, annotations with methods, expressions and statements) and a pluggable backend renders them as Java source (via a forked JavaPoet), Groovy-compatible source, Kotlin source (KotlinPoet), or directly as class files (ASM or the JDK 25 ClassFile API).

It also ships ready-made generators triggered by annotations: `@Builder`, `@StagedBuilder`, `@SuperBuilder`, `@Wither`, `@Delegate`, `@ToString`, `@EqualsAndHashCode`.

It is used inside Micronaut annotation processing (`TypeElementVisitor`, javac or KSP) of consuming builds, including other Micronaut modules. Technologies: Java 17+ (JDK 25 for CI and the JDK backend), Kotlin, Gradle with Micronaut build plugins, ASM, KotlinPoet.

```mermaid
flowchart LR
    user["Annotated classes / custom visitors"] --> visitors["TypeElementVisitor (sourcegen-generator)"]
    visitors --> model["ObjectDef model (sourcegen-model)"]
    model --> backend["SourceGenerator backend"]
    backend --> java["Java / Groovy source"]
    backend --> kt["Kotlin source"]
    backend --> cls["Class files"]
```

## Pages

- [Architecture](architecture.md): module layout, dependencies and design decisions.
- [Interfaces](interfaces.md): published artifacts, SPIs and consumed libraries.
- [Model](components/model.md): the language-neutral DSL.
- [Annotations and built-in visitors](components/annotation-visitors.md): `@Builder` and friends and the visitors behind them.
- [Source backends](components/source-backends.md): `SourceGenerator` SPI with Java, Groovy and Kotlin implementations.
- [Bytecode backends](components/bytecode-backends.md): ASM and JDK writers, source fallback, processor options.
- [Development](development.md): build, test suites, CI and release.
- [Glossary](glossary.md): project-specific terms.
