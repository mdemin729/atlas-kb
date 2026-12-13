---
title: Annotation processing (core-processor and language front-ends)
summary: How Java, Kotlin, Groovy and Python sources become generated bean definitions, $Exec dispatchers, introspections and AOP proxies — the AST layer, creator switchboard and bytecode writers in core-processor.
order: 40
sources:
  - core-processor/AGENTS.md
  - core-processor/build.gradle.kts
  - inject-java/src/main/java/io/micronaut/annotation/processing
  - inject-kotlin/src/main/kotlin/io/micronaut/kotlin/processing
  - inject-groovy/src/main/groovy/io/micronaut/ast/groovy
  - inject-python/build.gradle.kts
---

# Annotation processing (core-processor and language front-ends)

All of Micronaut's "framework work" happens here, at compile time. Each source language has a **front-end** that adapts its symbol model to a shared, language-neutral AST. `core-processor` then turns that AST into bytecode. The front-ends are javac annotation processing, Kotlin KSP, Groovy AST transforms, and the Pyronaut Python parser. `core-processor/AGENTS.md` is the detailed maintainer guide; this page summarises it.

## Modules

| Module | Front-end entry points | Notes |
|---|---|---|
| `core-processor` | `io.micronaut.inject.ast.*`, `io.micronaut.inject.writer.*`, `io.micronaut.inject.processing.*`, `io.micronaut.inject.visitor.*` | Shared engine. Depends on `inject`, `aop`, `micronaut-sourcegen-bytecode-writer`, ASM and JavaParser (`core-processor/build.gradle.kts`) |
| `inject-java` | `BeanDefinitionInjectProcessor`, `TypeElementVisitorProcessor`, `AggregatingTypeElementVisitorProcessor`, `PackageElementVisitorProcessor`, `MixinVisitorProcessor` (`inject-java/src/main/java/io/micronaut/annotation/processing/`) | javac `Processor`s; also used by Kapt |
| `inject-kotlin` | `BeanDefinitionProcessorProvider`, `TypeElementSymbolProcessorProvider` (`inject-kotlin/src/main/kotlin/io/micronaut/kotlin/processing/`) | KSP symbol processors |
| `inject-groovy` | `InjectTransform`, `TypeElementVisitorTransform`, `PackageElementVisitorTransform` (`inject-groovy/src/main/groovy/io/micronaut/ast/groovy/`) | Groovy global AST transformations |
| `inject-python` | `PythonAnnotationProcessor`, `PythonBeanDefinitionProcessor`, `PyronautCompiler` | Python sources; see [Python support](python.md) |
| `graal` | GraalVM feature and metadata generation visitors | Used as an annotation processor by most runtime modules |
| `inject-java-test`, `inject-groovy-test`, `inject-kotlin-test`, `inject-test-utils` | Compile-and-load test helpers | Used by the module tests |

## Pipeline

```mermaid
flowchart LR
  src["Annotated source<br/>Java / Kotlin / Groovy / Python"]
  fe["Language front-end<br/>ClassElement, MethodElement, ..."]
  vis["TypeElementVisitors<br/>ConfigurationMetadataWriterVisitor,<br/>IntrospectedTypeElementVisitor, ..."]
  factory["BeanDefinitionCreatorFactory"]
  creators["Creators<br/>DeclaredBeanElementCreator,<br/>FactoryBeanElementCreator, ..."]
  writers["Writers<br/>BeanDefinitionWriter, AopProxyWriter,<br/>BeanIntrospectionWriter, ..."]
  sg["sourcegen ObjectDef"]
  bc["ByteCodeWriterUtils (ASM)"]
  out["*.class + META-INF/micronaut/ service entries"]

  src --> fe --> vis --> factory --> creators --> writers --> sg --> bc --> out
```

1. A front-end supplies `ClassElement`, `MethodElement`, `FieldElement`, `PropertyElement` and `ParameterElement` implementations.
2. `TypeElementVisitor`s inspect and **mutate** annotation metadata. Examples: adding `@Property(name=...)` to configuration setters, `@Introspected` to validated configuration, and interceptor bindings.
3. `BeanDefinitionCreatorFactory` picks a creator per class:
   - configuration readers go to `ConfigurationReaderBeanElementCreator`, or to the introduction path for interfaces;
   - `@Factory` classes go to `FactoryBeanElementCreator`;
   - around advice goes to `DeclaredBeanElementCreator` with a proxy builder;
   - introduction advice goes to `AopIntroductionProxySupportedBeanElementCreator` / `IntroductionInterfaceBeanElementCreator`;
   - everything else goes to `DeclaredBeanElementCreator`.
4. Writers build `io.micronaut.sourcegen.model.ObjectDef` trees. **No Java source is produced.**
5. `ByteCodeWriterUtils` emits the bytecode with ASM. The language processor registers service descriptors for each `OutputObjectDef` that has a service type.

## Generated artifacts

| Writer | Generated class | Service type | Runtime base |
|---|---|---|---|
| `BeanDefinitionWriter` | `$Foo$Definition` | `BeanDefinitionReference` | `AbstractInitializableBeanDefinitionAndReference` |
| `ExecutableMethodsDefinitionWriter` | `$Foo$Definition$Exec` | none | `AbstractExecutableMethodsDefinition` (switch dispatch, written by `DispatchWriter`) |
| `BeanIntrospectionWriter` | `$Foo$Introspection` | `BeanIntrospectionReference` | `AbstractInitializableBeanIntrospectionAndReference` |
| `AopProxyWriter` | Proxy class named from the target definition plus `$Intercepted`, and a proxy bean definition | `BeanDefinitionReference` | Implements `Intercepted` / `InterceptedProxy` / `Introduced` |
| `RuntimeProxyBeanDefinitionWriter` | Runtime-proxy definition | `BeanDefinitionReference` | Calls a `RuntimeProxyCreator` |
| `EvaluatedExpressionWriter` | Expression class | none | `AbstractEvaluatedExpression` |

`ConfigurationMetadataWriterVisitor` also writes IDE configuration metadata at `finish(...)`.

## Rules worth knowing before changing code

- **AOP targets** must be non-final, non-private, non-static methods on non-final classes. Factory-produced around-advised beans are always proxy-target. `@Around(proxyTargetMode = ERROR | WARN | ALLOW)` controls what happens when the produced type has constructor arguments.
- **The proxy constructor** gets five hidden trailing parameters: `BeanResolutionContext`, `BeanContext`, `Qualifier`, the interceptor registration list, and `InterceptorRegistry`. Constructor interception (`@AroundConstruct`) hides these from interceptors.
- **Interceptor bindings are normalised at compile time.** `InterceptorBindingMembers` rewrites user stereotypes into internal `@InterceptorBinding(kind=AROUND|INTRODUCTION|AROUND_CONSTRUCT)` values, and `InterceptorBeanMapper` rewrites `@InterceptorBean`. The constructor-injected interceptor list is a *candidate set*. `DefaultInterceptorRegistry` performs the final per-method selection.
- **Configuration paths** are computed by `ConfigurationUtils.getTypePath(...)`. They are cached through `ConfigurationReader.PREFIX_CALCULATED`. `@EachProperty` appends `.*`, or `[*]` when `list = true`.
- **Do not add validation advice to configuration setters.** Configuration beans are validated through introspection.
- **Kotlin**: suspend functions include the continuation parameter in `getSuspendParameters()`. Kotlin default arguments go through synthetic `$default` methods and default-mask constructors (`MethodGenUtils`), so reflective dispatch of methods with Kotlin defaults is not supported.
- **Evaluated expressions** (`#{...}`) in annotation values compile to separate classes, deduplicated by name. The owning definition lists them in `@BuildTimeInit`.

## How to verify a change

`core-processor/AGENTS.md` suggests:

```bash
./gradlew -q :micronaut-core-processor:compileJava
./gradlew -q :micronaut-inject-java:compileTestJava :micronaut-inject-java:compileTestGroovy
```

Then run targeted tests in `inject-java`, `inject-groovy` or `inject-kotlin` that compile sample beans. AOP changes should cover around, around-construct, proxy-target, introduction and Kotlin cases.

## Related pages

- [DI runtime](di-runtime.md) covers the contracts that generated classes implement.
- [Python support](python.md) explains how Python modules become `ClassElement`s.
- [Glossary](../glossary.md) defines `$Definition`, `$Exec`, introspection and the other terms used here.
