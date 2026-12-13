---
title: DI runtime (core, inject, aop, context)
summary: How the runtime bean container works — BeanContext/ApplicationContext startup, soft-loaded bean definition references, qualifiers, scopes, AOP interceptor chains, environment and configuration, scheduling and events.
order: 30
sources:
  - core/build.gradle.kts
  - inject/AGENTS.md
  - inject/src/main/java/io/micronaut/context/DefaultBeanContext.java
  - inject/src/main/java/io/micronaut/context/env/Environment.java
  - context/src/main/java/io/micronaut/runtime/Micronaut.java
  - context/README.md
  - core/src/main/java/io/micronaut/core/io/service/MicronautMetaServiceLoaderUtils.java
---

# DI runtime (core, inject, aop, context)

The runtime half of Micronaut DI is made of these modules:

| Module | Main packages | Role |
|---|---|---|
| `core` | `io.micronaut.core.annotation`, `.convert`, `.type`, `.beans`, `.execution`, `.io`, `.propagation` | Shared foundation with no DI: `AnnotationMetadata`, `ConversionService`, `Argument`, `BeanIntrospection`, `ExecutionFlow`, service loading |
| `core-reactive` | `io.micronaut.core.async` | Reactive Streams helpers (`Publishers`) |
| `inject` | `io.micronaut.context`, `io.micronaut.inject`, `io.micronaut.context.env` | Bean container (`DefaultBeanContext`, `DefaultApplicationContext`), the contracts that generated code implements, environment and property sources |
| `aop` | `io.micronaut.aop` | `MethodInterceptor`, `InterceptorChain`, `DefaultInterceptorRegistry`, `@Around` / `@Introduction` / `@Adapter` |
| `context` | `io.micronaut.runtime`, `io.micronaut.scheduling`, `io.micronaut.logging` | `Micronaut.run`, `EmbeddedApplication`, `@Scheduled`, executors, `@EventListener`, logging system (`context/README.md`) |
| `runtime` | none (no `src/main`) | Aggregate artifact: only tests, plus `api` dependencies on `aop`, `context`, `context-propagation`, `core-reactive`, `discovery-core`, `http`, `inject`, `retry` (`runtime/build.gradle.kts`) |
| `context-propagation` | `io.micronaut.core.propagation` integrations | `PropagatedContext` across threads and Reactor |
| `retry` | `io.micronaut.retry` | `@Retryable`, `@CircuitBreaker` advice |

## Bean model

Each bean class compiled by a Micronaut processor produces one generated class. That class is both a `BeanDefinitionReference` (the cheap handle) and a `BeanDefinition` (the full description). See [Annotation processing](annotation-processing.md). Generated classes are listed in service files under `META-INF/micronaut/` (`core/src/main/java/io/micronaut/core/io/service/MicronautMetaServiceLoaderUtils.java:66`).

```mermaid
classDiagram
  class BeanType {
    getBeanType()
    isPrimary()
    getExposedTypes()
  }
  class BeanDefinitionReference {
    load()
    isEnabled(ctx)
    isContextScope()
  }
  class BeanDefinition {
    getConstructor()
    getInjectedFields()
    getExecutableMethods()
    getScope()
  }
  class InstantiatableBeanDefinition {
    instantiate(resolutionCtx, ctx)
  }
  class ExecutableMethod {
    invoke(target, args)
  }
  class AbstractInitializableBeanDefinitionAndReference
  BeanType <|-- BeanDefinitionReference
  BeanType <|-- BeanDefinition
  BeanDefinition <|-- InstantiatableBeanDefinition
  BeanDefinition --> ExecutableMethod : exposes
  AbstractInitializableBeanDefinitionAndReference ..|> BeanDefinitionReference
  AbstractInitializableBeanDefinitionAndReference ..|> InstantiatableBeanDefinition
```

The lifecycle described in `inject/AGENTS.md` is:

1. `BeanContext` discovers references **without loading user classes**. It checks `BeanContextConditional` (`@Requires`), qualifiers, indexes and `@Replaces`.
2. Only matching references are loaded with `BeanDefinitionReference.load(...)`.
3. `InstantiatableBeanDefinition.instantiate(...)` builds the instance with a `BeanResolutionContext`. Generated code resolves constructor, field, method, `@Value` and `@Property` dependencies through helpers in `AbstractInitializableBeanDefinition`.
4. Optional interfaces add behaviour: `InjectableBeanDefinition` (member injection), `InitializingBeanDefinition` (`@PostConstruct`), `DisposableBeanDefinition` (`@PreDestroy`), `ValidatedBeanDefinition`.
5. `ExecutableMethod` / `ExecutionHandle` give reflection-free invocation for `@Executable`, AOP, event listeners and startup processors.

### Qualifiers

`io.micronaut.inject.qualifiers.Qualifiers` is the factory for `Qualifier<T>`. Most implementations extend `FilteringQualifier`: name, annotation, stereotype, type-argument, `@Primary`, `@Any`, `@EachBean` and interceptor-binding qualifiers. Qualifiers must work on **unloaded** `BeanType` candidates as well as loaded definitions, because lookups reduce references before loading them (`inject/AGENTS.md`, "Qualifiers").

### Iterable beans

`@EachProperty` and `@EachBean` definitions are expanded at runtime by `DefaultApplicationContext.collectIterableBeans(...)` into `BeanDefinitionDelegate` instances, one per configuration key or per origin bean. Each delegate pushes its `ConfigurationPath` while it is constructed and injected (`core-processor/AGENTS.md`, "`@EachProperty`" and "`@EachBean`").

## Context startup

`DefaultBeanContext.start()` (`inject/src/main/java/io/micronaut/context/DefaultBeanContext.java:574`) is synchronized and runs once:

1. If a previous start failed, it refuses to start until the failure is cleaned up (`requireNoFailedStart`).
2. It enables dependency-graph tracking when development mode is on (`startContext`, line 602). [Dev mode](dev-mode.md) uses this graph to decide which beans a change affects.
3. `configureAndStartContext()` reads the bean references and registers configurations.
4. `initializeContext()` (line 3400) does the following, in order:
   - starts bean watches;
   - runs `ExecutableMethodProcessor`s for methods marked `@Executable(processOnStartup = true)`;
   - creates eager (`@Context`) beans;
   - processes `@Parallel` beans;
   - in the background, walks all references on `ForkJoinPool.commonPool()` to pre-check enabled beans.
5. It publishes a `StartupEvent` (line 627).

`DefaultApplicationContext` adds an `Environment` and property sources on top of this. The usual entry point is `Micronaut.run(Class, String...)` (`context/src/main/java/io/micronaut/runtime/Micronaut.java:655`). It builds the context, starts it (line 135), finds the `EmbeddedApplication` bean (for example the Netty server) and starts that too (line 146). `Micronaut` also handles *training runs* (`announceTrainingRun`, `finishTrainingRun`): an application is started and stopped to warm caches such as CDS/AOT. `TrainingWarmup` in `http-server` sends warm-up requests during such a run.

## Environment and configuration

| Concept | Where | Notes |
|---|---|---|
| Active environments | `Environment.ENVIRONMENTS_PROPERTY` = `micronaut.environments`, env var `MICRONAUT_ENVIRONMENTS` | `Environment.java:115-120`; environments are also deduced from the platform |
| Default property source name | `Environment.DEFAULT_NAME` = `application` | Files such as `application.yml` / `application-<env>.properties` |
| Extra files | `micronaut.config.files` | `Environment.java:190` |
| Typed binding | `@ConfigurationProperties`, `@EachProperty`, `@Value`, `@Property` | Paths are computed at compile time; see [Annotation processing](annotation-processing.md) |
| Refresh | `@Refreshable` scope, `RefreshEvent` | Triggered by `POST /refresh` ([Management](management.md)) |

YAML support needs SnakeYAML on the classpath (`compileOnly` in `inject/build.gradle.kts`).

## AOP at runtime

Generated proxies hold `$proxyMethods` and `$interceptors` arrays. At construction they resolve per-method interceptor chains through `InterceptorChain.resolveAroundInterceptors(...)` / `resolveIntroductionInterceptors(...)`. They then call `MethodInterceptorChain.proceed()` on each invocation. `DefaultInterceptorRegistry` makes the final choice per method by matching `@InterceptorBinding` values and ordering with `OrderUtil`. An introduction method with no interceptor fails, unless it is an `@Adapter` method, in which case `AdapterIntroduction` is synthesised (`core-processor/AGENTS.md`, "Interceptor Beans And Runtime Resolution"). The six proxy modes (default around, proxy-target, lazy, hot-swap, introduction, runtime proxy) are listed in `inject/AGENTS.md`.

## Scheduling, events and executors (`context`)

- `@Scheduled` methods are found by `ScheduledMethodProcessor` (an `ExecutableMethodProcessor`) and run on `TaskScheduler` (`ScheduledExecutorTaskScheduler`). Cron parsing is in `io.micronaut.scheduling.cron.CronExpression`.
- Named executors (`TaskExecutors.IO`, `BLOCKING`, `SCHEDULED`, ...) come from `micronaut.executors.*` (`ExecutorConfiguration.PREFIX`). Virtual threads are used when available (`LoomSupport`).
- `ApplicationEventPublisher` / `@EventListener` dispatch events such as `StartupEvent`, `ShutdownEvent`, `RefreshEvent`, `ServerStartupEvent`.
- Graceful shutdown is configured under `micronaut.lifecycle.graceful-shutdown` (`context/src/main/java/io/micronaut/runtime/graceful/GracefulShutdownConfiguration.java`).
- The HTTP `@RequestScope` lives in the `http` module (`http/src/main/java/io/micronaut/runtime/http/scope/RequestScope.java`), not in `context`.

## Non-obvious behaviour

- **Reflection is allow-listed per class.** The `noReflection` block in each `build.gradle.kts` lists every class allowed to load classes, use `ServiceLoader`, or reflect, together with the category. A new reflective call fails the build until it is added.
- **Generated code is ABI.** Changing a default method on `BeanDefinition`, `ExecutableMethod` or similar interfaces can break definitions compiled by older processors (`inject/AGENTS.md`, "Change Guidance").
- **A failed start is sticky.** A context whose start threw must be cleaned up (`stopFailedStart`) before it can start again. This matters for dev-mode restarts.
- **`@EachBean` with a missing origin argument** is treated as a disabled bean, not as a missing dependency (`core-processor/AGENTS.md`).
