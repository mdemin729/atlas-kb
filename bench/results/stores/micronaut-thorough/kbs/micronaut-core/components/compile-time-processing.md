---
title: Compile-time processing
summary: How core-processor and the inject-java processors turn annotated classes into $Definition beans, AOP proxies and META-INF/micronaut entries, round by round, and what the runtime expects.
order: 20
sources:
  - core-processor
  - inject-java
  - inject
  - graal/src/main/java/io/micronaut/graal/reflect/GraalTypeElementVisitor.java
  - core-processor/build.gradle.kts
  - inject/build.gradle.kts
---

# Compile-time processing

## Responsibility

Replace runtime reflection and proxy generation. During compilation Micronaut reads annotated types and writes extra classes: bean definitions (`$Definition`), AOP proxies (`$Intercepted`), executable-method tables (`$Exec`), bean configurations (`$BeanConfiguration`), introspections and GraalVM reflection metadata. At runtime `inject` and `context` only discover and wire those classes (see [Inject, AOP and context runtime](inject-and-context.md)).

| Module | Role |
|---|---|
| `core-processor` | Language-neutral engine: element model (`io.micronaut.inject.ast`), visitor API (`io.micronaut.inject.visitor`), bean-definition creators (`io.micronaut.inject.processing`), class writers (`io.micronaut.inject.writer`, `io.micronaut.aop.writer`), annotation metadata building (`io.micronaut.inject.annotation`), expression language (`io.micronaut.expressions`), built-in visitors. |
| `inject-java` | The javac front end: five `javax.annotation.processing.Processor` classes plus `JavaVisitorContext` and the `Java*Element` adapters. |
| `inject-kotlin`, `inject-groovy` | KSP and Groovy AST front ends over the same engine (their sources were not read for this page). |
| `inject-python` | The Python front end, described in [Python compiler](python-compiler.md). |
| `graal` | `GraalTypeElementVisitor` writes native-image reflection metadata. Runtime counterpart: `GraalReflectionConfigurer` (`$ReflectConfig` classes) in `core`. |

A new front end only adapts its compiler model to `io.micronaut.inject.ast` and a `VisitorContext`; all generation stays in `core-processor`. Libraries in this repo list `annotationProcessor(projects.micronautInjectJava)` to be processed themselves.

## Processors under javac

`inject-java/src/main/resources/META-INF/services/javax.annotation.processing.Processor` lists, in this order:

| Processor | What it does |
|---|---|
| `MixinVisitorProcessor` | Supports only `@Mixin`. Runs first so mixin annotations are applied to their target (`VisitorUtils.applyMixin`) before anything reads the target's metadata. |
| `PackageElementVisitorProcessor` | Runs `PackageElementVisitor`s. |
| `TypeElementVisitorProcessor` | Runs `TypeElementVisitor`s of kind `ISOLATING`; also owns the beans that visitors register. |
| `AggregatingTypeElementVisitorProcessor` | Subclass that runs the `AGGREGATING` visitors and declares Gradle's aggregating incremental type. |
| `BeanDefinitionInjectProcessor` | Writes the bean definitions with `BeanDefinitionCreatorFactory`. |

`inject-java/src/main/resources/META-INF/gradle/incremental.annotation.processors` registers the same set as `dynamic` and also names `AggregatingPackageElementVisitorProcessor`, which is not in the `Processor` services file; how it is activated was not determined from the repository.

```mermaid
flowchart LR
    src["Annotated sources"] --> mixin["MixinVisitorProcessor"]
    mixin --> pkg["PackageElementVisitorProcessor"]
    pkg --> tev["TypeElementVisitorProcessor<br/>(isolating visitors)"]
    tev --> agg["AggregatingTypeElementVisitorProcessor"]
    agg --> bdi["BeanDefinitionInjectProcessor"]
    bdi --> writers["BeanDefinitionWriter / AopProxyWriter<br/>(sourcegen ObjectDef, ASM)"]
    writers --> out["Class files + META-INF/micronaut entries"]
```

### Supported annotations and incremental processing

`AbstractInjectAnnotationProcessor` (`inject-java/.../AbstractInjectAnnotationProcessor.java`) is the base class. With `micronaut.processing.incremental=true` the processor narrows `getSupportedAnnotationTypes()` to `javax.inject.*`, `jakarta.inject.*`, `io.micronaut.*`, the annotations and packages registered by annotation mappers, the annotations the visitors ask for and anything in `micronaut.processing.annotations`; otherwise it claims `*`. The default incremental type is `org.gradle.annotation.processing.isolating`; the aggregating subclass overrides it. `TypeElementVisitorProcessor.getSupportedAnnotationTypes()` returns `*` as soon as one loaded visitor declares `aggregatesCompilation()`, and `getSupportedOptions()` then swaps the isolating option for the aggregating one, because Gradle reads that option before any class is processed.

Processor options (`micronaut.processing.*`, project dir, group, module) are copied to system properties for the duration of processing (`ProcessorOptionsSystemProperties`), kept for compatibility with third-party visitors such as OpenAPI.

### Rounds and postponement

Classes whose supertypes or interfaces are not resolvable yet are postponed, not failed: `BeanDefinitionInjectProcessor` throws and catches `PostponeToNextRoundException`, keeps a `postponed` map, and retries in the next round. Only in the final round does it warn that a class was skipped "because of prior error" (usually a missing class on the compile classpath). Annotation metadata cached for a postponed element is cleared before the retry (`AbstractAnnotationMetadataBuilder.clearMutated`). `JavaVisitorContext` clears its resolved-symbol caches in `newRound()` because javac symbols do not survive a round.

### How `TypeElementVisitorProcessor` visits

1. Visitors are loaded once in `init` via `SoftServiceLoader` (falling back to `java.util.ServiceLoader`), dropped if `isEnabled()` is false or their `@Requires(sdk = MICRONAUT, version = ...)` is not met (a warning is reported), and only those whose `getVisitorKind()` equals the processor's kind are kept. They are ordered by `OrderUtil.reverseSort`; `start` is called on each.
2. Each round collects the type elements annotated with the annotations javac passes plus `roundEnv.getRootElements()`, minus Groovy classes and classes annotated `@Generated` (so Micronaut output is never re-visited). Classes imported by the visited classes (`VisitorUtils.collectImportedElements`, e.g. through `@ClassImport`) are added once, even when several importers name them.
3. A visitor's `query()` (`TypeElementQuery`) decides whether constructors, methods, fields and enum constants are visited. Higher-priority visitors see every class before lower ones.
4. Elements that raise `ElementPostponedToNextRoundException` are postponed together with any associated beans they registered (`removeBeansOfPostponedTypes`).
5. After the visits a non-final round calls `finishRound` on each visitor. In the final round the output visitors switch to "whole compilation" mode, `finishCompilation` runs, and `finish` runs every round. Registered beans (`registerBean`, `addAssociatedBean`) are numbered per round and written through `AbstractBeanDefinitionBuilder.buildRound`/`build`.

The lifecycle contract is documented in `core-processor/.../TypeElementVisitor.java`: a visitor that overrides `finishCompilation` must return `true` from `aggregatesCompilation()`, so the build knows every class has to be revisited when any source changes. Files written there carry no originating element for Gradle's filer, because they follow from the whole compilation. KSP elements are invalid after their round; Python compiles in a single round.

### Output files

`AnnotationProcessingOutputVisitor` writes classes with `Filer.createClassFile`, except in the final round, where it uses `createResource(CLASS_OUTPUT, ...)` to avoid javac's "not processed" warning. Service entries are empty marker files at `META-INF/micronaut/<service type>/<class name>`; `META-INF/micronaut/io.micronaut.core.beans.BeanIntrospectionReference/<name>` is the introspection form (`BeanIntrospectionWriter`). `DirectoryClassWriterOutputVisitor` writes the same path layout to disk for non-javac front ends. With Gradle's filer, only the first originating element is passed (isolating processors track one), and none when a file follows from the whole compilation.

## Deciding what a class becomes

`BeanDefinitionCreatorFactory.produce(classElement, builderFactory, visitorContext)` (`core-processor/.../processing/BeanDefinitionCreatorFactory.java`) is the single decision point shared by javac, KSP, Groovy and Python. It first validates the bean constructor, then picks a creator in this precedence:

| # | Condition on the class | Creator |
|---|---|---|
| 1 | has stereotype `@ConfigurationReader` | `ConfigurationReaderBeanElementCreator` (interface: `IntroductionInterfaceBeanElementCreator`) |
| 2 | non-abstract `@Factory` | `FactoryBeanElementCreator` |
| 3 | non-abstract, around advice, not itself an `Interceptor` | `DeclaredBeanElementCreator` with proxy (with introduction: `AopIntroductionProxySupportedBeanElementCreator(true)`) |
| 4 | introduction advice, not an `Interceptor` | `AopIntroductionProxySupportedBeanElementCreator(false)`; an interface goes to `IntroductionInterfaceBeanElementCreator` |
| 5 | other interface | nothing |
| 6 | scope, `@Bean`, `@DefaultScope`, or non-abstract with `@Executable`, a qualifier, an `@Inject` constructor, or `@Inject` method/field | `DeclaredBeanElementCreator` |
| 7 | anything else | nothing |

`mayProduce(classElement)` (since 5.3.0) exposes the same choice without producing. Producing throws a `ProcessingException` for `groovy.lang.Singleton` and for enums. The comment in `selectCreator` records why an `Interceptor` declaring `@InterceptorBinding(kind = INTRODUCTION)` is excluded: otherwise it would be proxied with its own lifecycle bindings and resolve itself recursively.

`DeclaredBeanElementCreator` (sealed: permits the AOP, configuration and factory creators) walks properties, fields and methods. Per method it applies, in order: lifecycle and injection (`@PostConstruct`, `@PreDestroy`, `@Inject` setters), the `@Bean(preDestroy = "...")` callback (resolved up front; an unresolvable name is a compile error, and the callback is never advised), AOP (`visitAopMethod`), then executable methods. It rejects final methods with advice, private or static advised methods, and static lifecycle methods unless `@Executable`. `FactoryBeanElementCreator` builds one definition per `@Bean` method, field or property, merges produced-type and producing-element metadata, applies proxy advice to the produced type and enforces `Around.proxyTargetMode` (ALLOW, WARN, ERROR default) when the produced type has constructor arguments but no default constructor. `ConfigurationReaderBeanElementCreator` turns setters/fields into `@Property` injection with a path computed by `ConfigurationMetadataBuilder.calculatePath`, and handles `@ConfigurationBuilder`.

Creators return `OutputObjectDef`s (a sourcegen `ObjectDef`, an optional service class and originating elements). `ByteCodeWriterUtils.writeByteCode` renders them with ASM `COMPUTE_MAXS | COMPUTE_FRAMES`; when a type is not loadable it computes common super classes through the `VisitorContext` instead of the class loader.

## Built-in visitors in `core-processor`

Registered in `core-processor/src/main/resources/META-INF/services/`:

- `TypeElementVisitor`: `IntrospectedTypeElementVisitor`, `MapperVisitor`, `BeanImportVisitor`, `ContextConfigurerVisitor`, `ExecutableVisitor` (warns on `@Nullable` primitives of executable methods), `InternalApiTypeElementVisitor`, `ConfigurationReaderVisitor`, `ConfigurationMetadataWriterVisitor`, `AsyncTypeElementVisitor`, `RegisterAnnotationsVisitor`, `TypeHierarchyImportVisitor`.
- `PackageElementVisitor`: `PackageConfigurationImportVisitor`, `IntrospectedPackageElementVisitor`, `RegisterAnnotationsVisitor$OnPackage`.
- `AnnotationMapper`, `AnnotationRemapper`, `AnnotationTransformer`, `ConfigurationMetadataWriter` files for the annotation pipeline and configuration metadata (`JsonConfigurationMetadataWriter`, `JsonSchemaConfigurationMetadataWriter`).

## What the runtime expects (`inject` side)

```mermaid
sequenceDiagram
    participant ctx as DefaultBeanContext
    participant svc as DefaultBeanDefinitionService
    participant prov as DefaultBeanDefinitionsProvider
    participant meta as MicronautMetaServiceLoaderUtils
    participant ref as BeanDefinitionReference
    ctx->>svc: initialize
    svc->>prov: provide(classLoader)
    prov->>meta: findMetaMicronautServiceEntries(BeanDefinitionReference)
    meta-->>prov: instantiated references that are present
    svc->>ref: isEnabled(context) using Requires conditions
    ref-->>ctx: load() the $Definition class on demand
```

- Generated references extend `AbstractInitializableBeanDefinitionReference` (flags such as `isPrimary`, `isSingleton`, `isConditional`, `requiresMethodProcessing`, `isProxiedBean`); `isPresent()` swallows `TypeNotPresentException`/`ClassNotFoundException`/`NoClassDefFoundError`, so beans whose classes are absent are skipped silently, and any other error becomes a `BeanContextException`.
- Generated definitions extend `AbstractInitializableBeanDefinition`, constructed with constructor/method/field references, annotation metadata, executable-method tables and type-argument maps. The constructor wraps metadata that has expressions in `EvaluatedAnnotationMetadata` and copies `AbstractExecutableMethodsDefinition` so contexts do not share method state.
- `RequiresCondition` evaluates `@Requires` in two stages: conditions that need no other beans run on the reference (skipped when the annotation has evaluated expressions), the rest after load.
- `BeanDefinitionValidator` is the hook the validation module plugs in; `RequiresValidation` marks types the creators route through validation advice (`io.micronaut.validation.Validated`).
- A prebuilt service index (`ServiceIndex`) can replace classpath scanning; see [Inject, AOP and context runtime](inject-and-context.md).

## Non-obvious points

- `core-processor` disables the reflection check (`noReflection { checkedSourceSets = emptySet() }`) because it runs only at build time; `inject` keeps an allow-list and has Checkstyle disabled for main sources.
- Reflection use inside the engine is limited to `ReflectionUtils.getRequiredInternalMethod(...)` lookups that bind generated code to runtime methods (see the constants at the top of `BeanDefinitionWriter`); renaming those runtime methods breaks code generation.
- `AbstractInjectAnnotationProcessor.getSupportedSourceVersion()` returns the latest source version, never below 17.
- How an application build wires these processors in belongs to the Micronaut build plugins, which live outside this repository.
