---
title: Compile-time processing
summary: How core-processor and the inject-java/groovy/kotlin/python modules turn annotated source into bean definitions, AOP proxies and metadata at build time.
order: 20
sources:
  - core-processor/build.gradle.kts
  - inject-java/src/main/resources/META-INF/services/javax.annotation.processing.Processor
  - inject/build.gradle.kts
---

# Compile-time processing

## Responsibility

Micronaut avoids runtime reflection by generating classes during compilation. The generation machinery lives in `core-processor` (language-neutral) plus one front-end module per language.

## Modules

| Module | Role |
|---|---|
| `core-processor` | Element abstraction (`ClassElement`, `MethodElement`, ...), visitors, bytecode writing (depends on `inject`, `aop`, sourcegen `bytecode-writer`, ASM, JavaParser: `core-processor/build.gradle.kts:6-14`). Also holds `io.micronaut.expressions` (`EvaluatedExpressionWriter`) for compile-time evaluated expressions |
| `inject-java` | `javax.annotation.processing` processors |
| `inject-groovy` | Groovy AST transformations |
| `inject-kotlin` | Kotlin KSP-based processing |
| `inject-python` | Python front end, see [python-support](python-support.md) |
| `inject-java-helper`, `inject-java-helper2` | Helper modules for the Java processor (purpose not determined in detail) |
| `inject-*-test`, `inject-test-utils` | Test harnesses for compiling snippets and asserting on generated definitions |

## Java processors

`inject-java/src/main/resources/META-INF/services/javax.annotation.processing.Processor` registers five processors in package `io.micronaut.annotation.processing`:

- `BeanDefinitionInjectProcessor` generates bean definitions
- `TypeElementVisitorProcessor` and `AggregatingTypeElementVisitorProcessor` run `TypeElementVisitor` extensions (used by other modules, e.g. HTTP/validation, to generate more metadata)
- `PackageElementVisitorProcessor`, `MixinVisitorProcessor`

## What consumers must do

Every module that declares beans or uses AOP adds `annotationProcessor(projects.micronautInjectJava)` (for example `http-server-netty/build.gradle.kts:23`, which also adds `micronautGraal` for native-image metadata). Third-party libraries extend processing by shipping `TypeElementVisitor` implementations discovered through service loading.

## Non-obvious points

- `inject` itself is compiled without the processor having generated its own beans; `checkstyleMain` is disabled there (`inject/build.gradle.kts:44`).
- The runtime counterparts of the generated code are `AbstractInitializableBeanDefinition` and `AbstractExecutableMethod` in `inject/src/main/java/io/micronaut/context/`; see [runtime-context](runtime-context.md).
