---
title: Inject, AOP and context runtime
summary: Runtime DI: core services, DefaultBeanContext lifecycle, environment and conditions, aop interceptor chains, Micronaut.start, scopes and scheduling in context, and retry.
order: 30
sources:
  - core
  - inject
  - aop
  - context
  - retry
  - core-reactive
  - context-propagation/build.gradle.kts
---

# Inject, AOP and context runtime

The runtime half of Micronaut DI loads what [compile-time processing](compile-time-processing.md) generated and wires it. The module split is not what the names suggest: `inject` holds the bean context and the environment (`io.micronaut.context.*`), while `context` holds the application-level services (`io.micronaut.runtime.*`, `scheduling`, `logging`).

| Module | Contents |
|---|---|
| `core` | Annotation metadata API, `convert`, `beans` (introspection), `bind`, `execution`, `propagation`, `io.service`, `optim`, `order`, `type` (`Argument`), `naming`, `reflect`, `util`, `expressions`, `graal`, `cli`, `attr`, `serialize`, `value`, `version`. |
| `core-reactive` | `io.micronaut.core.async` publishers and converters, e.g. `CompletionStagePublishers`. |
| `inject` | `BeanContext`/`DefaultBeanContext`/`DefaultApplicationContext`, bean definition base classes, `context.env` (environment and property sources), `context.conditions`, `context.event`, `context.scope`, `context.processor`, `context.watch`, `context.reload`, `inject.qualifiers`, `inject.annotation`, `inject.beans`, `inject.provider`. |
| `aop` | `Interceptor`, `MethodInterceptor`, chains (`aop.chain`), `InterceptedMethod` adapters, runtime proxies (`aop.runtime`). |
| `context` | `Micronaut`, refresh/thread-local scopes, `@Scheduled`/`@Async`, executors, graceful shutdown, file watching, logging systems, executor context propagation. |
| `context-propagation` | SLF4J MDC propagation (`io.micronaut.context.propagation.slf4j`). |
| `retry` | `@Retryable`, `@CircuitBreaker`, `@Fallback`, named policies and circuits. |

## `core`: the shared infrastructure

### Service loading

`SoftServiceLoader` (`core/.../io/service/SoftServiceLoader.java`) is a `ServiceLoader` variant that does not fail on missing classes. `collectAll` first looks for a registered static loader (`STATIC_SERVICES`, supplied through `StaticOptimizations`, used for native images); otherwise it reads `META-INF/services/<type>` and instantiates entries, silently ignoring `NoClassDefFoundError`/`ClassNotFoundException`, possibly in parallel (`disableFork()` turns that off).

Bean definitions are not found through `META-INF/services` but through `MicronautMetaServiceLoaderUtils.findMetaMicronautServiceEntries` (`META-INF/micronaut/<service type>/<class>`). It scans the zip central directory of every class path entry itself, caches the result per class loader, and serves a registered static loader first. `ServiceIndex` (internal API for packaging tools) can replace the scan with a precomputed list for a closed class path; it is only used for the class loader it was built for, is ignored in native images, can be switched off with `micronaut.service.index.enabled=false` and cross-checked with `micronaut.service.index.validate=true`, and if it lists the class path the first lookup compares it with the real one and falls back to scanning with a `WARN` on mismatch.

`StaticOptimizations` is the container for precomputed data. Values are set by `StaticOptimizations.Loader` services at class initialization; setting a value after it was read throws `IllegalStateException` (run with `-Dmicronaut.optimizations.capture.read.trace=true` to get the reader's stack), `SetOnce` values can be set only once, `JvmOnly` values are skipped in image code.

### Conversion, introspection, binding

- `DefaultMutableConversionService` resolves a converter by `(source, target, formatting annotation)`: internal converters, then a cache, then custom converters, then a walk over the source and target type hierarchies (`findTypeConverter`); misses are cached as `UNCONVERTIBLE`. A value that is already an instance of the target (and is not an `Iterable`/`Map`) is returned unchanged. Registering or removing a converter invalidates the cache. Converters can also come from `TypeConverterRegistrar` services and, in an application context, from `TypeConverter` beans (`initializeTypeConverters`).
- `DefaultBeanIntrospector` finds `BeanIntrospectionReference` services per class loader (soft-referenced indexes for loaders other than its own; `micronaut.introspections.use.context.classloader` makes it follow the thread context loader) and consults `BeanIntrospectionFallback`s when no generated introspection exists.
- `DefaultExecutableBinder` binds each `Argument` of an `Executable` through an `ArgumentBinderRegistry`; a missing value is `null` for `@Nullable` arguments, otherwise a `ConversionErrorException` or `UnsatisfiedArgumentException`.
- `ExecutionFlow` (`core.execution`) is the framework's internal async abstraction: it is an immediate value or error until something is asynchronous, so the hot request path avoids reactive types. `ExecutionFlow.async(executor, supplier)` wraps the task with `PropagatedContext.wrapCurrent`.
- `PropagatedContext` (`core.propagation`, experimental) is an immutable list of elements. Thread-local propagation is the default; `PropagatedContext.supportsScopes()` is false in `scoped-value` mode (`micronaut.propagation=scoped-value`), where only callback forms such as `propagate(Supplier)` work.
- `OrderUtil` sorts `Ordered` objects and `AnnotationMetadata` with `@Order`; filters, interceptors and property sources all use it.

## `inject`: the bean context

`DefaultBeanContext` is `sealed` and permits only `DefaultApplicationContext`. Lifecycle (`inject/.../DefaultBeanContext.java`):

```mermaid
sequenceDiagram
    participant app as Caller
    participant ctx as DefaultApplicationContext
    participant env as DefaultEnvironment
    participant bc as DefaultBeanContext
    participant svc as DefaultBeanDefinitionService
    app->>ctx: start
    ctx->>env: start (deduce names, read property sources)
    ctx->>bc: start
    bc->>bc: registerConversionService
    bc->>svc: configure: read bean configurations and BeanDefinitionReferences
    bc->>bc: initialize event listeners and type converters
    bc->>bc: processExecutableMethodsProcessAtStartup
    bc->>bc: eager beans then parallel beans
    bc-->>app: publish StartupEvent
```

- **start**: `start()` is synchronized, refuses to run after a failed start until the failure is cleaned up (`requireNoFailedStart`), and sets `startFailed` if `startContext` throws. `configure()` can only be called before start (`ConfigurationException` otherwise). `configureContextInternal` initializes tracers, reads `BeanConfiguration`s and bean definition references, bumps an epoch that invalidates candidate caches, and adopts retained registrations (development mode).
- **startup work** (`initializeContext`): start the bean watch registry, run `@Executable(processOnStartup = true)` methods through `ExecutableMethodProcessor` beans, create eager beans (`initializeEagerBeans`; which beans count is configured by the context configuration's `eagerInitAnnotated`), start parallel (`@Parallel`) beans on a discovery thread, and kick off a background pass that checks the remaining definitions' conditions.
- **stop**: publishes `ShutdownEvent`, waits up to 10 s for parallel startup, destroys singletons, then repeats up to `MAX_SHUTDOWN_PASSES = 10` times for singletons created by `@PreDestroy` hooks, and finally resets the context. `stopRetaining(predicate)` (5.3.0, experimental) stops the context but returns the registrations the predicate keeps, so a dev-mode restart can hand them to the next context.
- **application context**: creates the `Environment` (with a bootstrap property-source locator when bootstrap is enabled by configuration, the `Environment.BOOTSTRAP_CONTEXT_PROPERTY` system property, or the presence of a `BootstrapPropertySourceLocator` bean), registers the environment and conversion service as `RuntimeBeanDefinition`s, runs the `ApplicationContextConfigurer`, and starts the environment before the bean context. Named `@EachProperty`/`@EachBean` instances are created as `BeanDefinitionDelegate`s with a `ConfigurationPath` qualifier.

### Definitions and lookup

`DefaultBeanDefinitionService` (`inject/.../context/beans`) holds `BeanDefinitionProducer`s indexed by bean type, exposed types and `@Indexed` types, with eager indexes for types the context itself needs (`ResourceLoader`, `TypeConverter`, `ApplicationEventListener`, the bean event listeners, `ConversionService`). Runtime-registered definitions (`RuntimeBeanDefinition`) are added to the same indexes. `SingletonScope` keeps one registration per definition identity and a per-definition lock that survives a failed creation, so concurrent callers contend on one object. `Qualifiers` builds qualifiers from annotation metadata (`byName`, `byType`, `any`, `none`, composite, filtering).

### Environment and configuration

`DefaultEnvironment` (`inject/.../context/env`) works in this order:

1. **Names and packages** (`DefaultEnvironmentAndPackageDeducer`): explicit names from the builder, system property and environment variable; then optional deduction from the call stack (`performStackTraceInspection`, which can also deduce the package) and from the platform (`KUBERNETES_SERVICE_HOST`, `VCAP_SERVICES`, `DYNO`, `GAE_ENV`, `AWS_LAMBDA_FUNCTION_NAME` for functions, plus file/DNS probes for EC2, GCP, Oracle Cloud, DigitalOcean; Azure is marked "not yet implemented"). Deduction can be switched off by builder, environment variable or system property; cloud deduction has its own switch. If nothing is specified the configuration's default environments apply.
2. **Property sources** (`loadProperties`): for each config location, `application` (or the configured name) with each active environment suffix through every `PropertySourceLoader` (properties built in; YAML needs `snakeyaml`); then the system-properties source and the environment-variable source (a Kubernetes variant when `k8s` is active); then files named by the `MICRONAUT_CONFIG_FILES` variable or the property-sources system property; then `PropertySourcesLocator`s (including `ConfigImportPropertySourcesLocator` for config imports and the bootstrap locator). Everything is sorted with `OrderUtil` and processed into the resolver. Sources loaded by a read are marked refreshable and are dropped and re-read by a refresh; sources added by `addPropertySource` survive.
3. **Placeholders and expressions** resolve through `DefaultPropertyPlaceholderResolver` with `PropertyExpressionResolver` services.

### Conditions

`@Requires` is evaluated by `RequiresCondition` in two stages: requirements that need no other bean (`property`, `env`, `classes`, `missing`, `resources`, `os`, `sdk`, `configuration`, ...) run against the `BeanDefinitionReference` before it is loaded (references whose requirement has evaluated expressions wait), requirements on beans (`beans`, `missingBeans`, `bean`), custom conditions and expressions run once the definition is loaded or when the reference is a combined definition-and-reference. The implementations are the `Matches*Condition` classes in `context.conditions`, created by `MatchesConditionUtils.createConditions`. Failures are tracked per component (`trackDisabledComponent`) for the beans endpoint and tracers.

### Events, scopes, processors, reload

`context.event` has `ApplicationEvent`s, bean lifecycle listeners (`BeanCreatedEventListener`, `BeanInitializedEventListener`, `BeanPreDestroyEventListener`, `BeanDestroyedEventListener`) and `StartupEvent`/`ShutdownEvent`. `context.scope` defines `CustomScope`. `context.processor` defines `BeanDefinitionProcessor` and `ExecutableMethodProcessor` (processors registered after startup receive only additions through an adapter). `context.watch` and `context.reload` are the contracts the development launcher uses: `BeanWatch` over methods, definitions and configuration; `BeanRetentionPolicy`, `ClassChangeEvent`, `RequestAdmission`, `InPlaceResourceReloader` (see [Development mode](dev-mode.md)). `BeanDefinitionValidator` and `RequiresValidation` are the extension points for the validation module.

## `aop`

An `Interceptor<T, R>` is `@Indexed(Interceptor.class)` and `Ordered`; `InterceptPhase` fixes standard positions: `VALIDATE -120`, `CACHE -100`, `TRACE -80`, `RETRY -60`, `ASYNC -40`, `TRANSACTION -20`. At bean creation the generated definition calls `InterceptorChainFactory`; `DefaultInterceptorRegistry` selects the interceptors for a method:

- applicable bindings come from `@InterceptorBinding` values of the matching `InterceptorKind` (`AROUND`, `INTRODUCTION`, `AROUND_CONSTRUCT`, lifecycle kinds);
- an interceptor bean is chosen if it is named by `@InterceptorBinding(interceptorType=...)` (legacy `@Type`) or all its own bindings are satisfied at the intercept point (`ExactInterceptorBindingQualifier`); `ConstructorInterceptor<T>` type arguments restrict the declaring type; the result is sorted with `OrderUtil.ORDERED_COMPARATOR`;
- an introduction method without any interceptor throws `IllegalStateException` with a hint, unless the method carries `@Adapter`, in which case `AdapterIntroduction` is used.

`MethodInterceptorChain.proceed()` walks the array; past the last interceptor it invokes the target, or throws `UnimplementedAdviceException` if the target is an `Introduced` instance and the method is abstract. `InterceptedMethodUtil.of(context, conversionService)` picks the adapter an interceptor uses to be agnostic of the return type: Kotlin suspend, `CompletionStage`/`Future`, reactive (`ReactorInterceptedMethod` when Reactor is present, else `PublisherInterceptedMethod`) or synchronous. Since 5.3.0 lifecycle chains reuse the candidates captured during bean creation (`captureLifecycleCandidates`); definitions compiled by older versions keep the binding-based path (the old static `MethodInterceptorChain.initialize` is deprecated for that reason).

## `context`

- `Micronaut.start()` (`context/.../runtime/Micronaut.java`): optionally prefetches bean definitions on a pool, prints the banner, builds the context, starts the environment first (so the training-run switch `ApplicationConfiguration.TRAINING_ENABLED` can be read), registers a shutdown hook, starts the context, finds the single `EmbeddedApplication` bean (or the type asked for), starts it and logs "Startup completed". If it `keepAlive`s it spawns a daemon monitor thread (`micronaut-shutdown-monitor-thread`, polls every 250 ms) and blocks on a latch. Startup exceptions go to `handleStartupException` with registered exit handlers, and the JVM exits only when `isExitAllowed(environment)` says so; with no embedded application it runs as a CLI.
- `RefreshScope` (`@Refreshable`) keeps created beans by `BeanIdentifier` with a read/write lock per bean; a `RefreshEvent` goes through `DefaultConfigurationRefresher` (configuration beans first, then refreshable beans) and `disposeAffected(ConfigurationChange)` disposes the beans whose declared prefixes the change touches, plus those that declare none.
- `ScheduledMethodProcessor` watches `@Scheduled` methods through `WatchableBeanContext.methods(Scheduled.class)`: the first batch is scheduled in parallel at `StartupEvent`; on reload a method that comes back with the same schedule keeps its timers (retargeted to the new bean), otherwise they are cancelled. Schedules containing `${...}` placeholders get configuration watches so changing the key reschedules.
- `ExecutorFactory` creates `ExecutorService` beans per `ExecutorConfiguration` (`FIXED`, `CACHED`, `SCHEDULED`, `WORK_STEALING`, `THREAD_PER_TASK`), with virtual-thread factories when configured, wraps them in `ContextPropagatingExecutorService` unless `propagateContext` is false, and registers scheduled executors for graceful shutdown.
- Also in `context`: `GracefulShutdownManager`/`GracefulShutdownCapable`, `LoggingSystem` implementations for Logback and Log4j, `scheduling.io.watch` file watchers, time converters, `runtime.server.EmbeddedServer`.

## `retry`

`@Retryable` is `@Around` bound to `DefaultRetryInterceptor`. Defaults: `attempts = "3"`, `delay = "1s"`, `multiplier = "1.0"`, `jitter = "0.0"`, `capturedException = Exception.class`, includes/excludes or a `RetryPredicate`. `@CircuitBreaker` defaults: `attempts = "3"`, `delay = "500ms"`, `maxDelay = "5s"`, `reset = "20s"`, optional rolling-window settings (`requestVolumeThreshold`, `failureRatio`, `successThreshold`). Since 5.3.0 `name` selects a policy or a shared circuit from `RetryRegistry`/`CircuitBreakerRegistry` (policies under `micronaut.retry.policies.<name>`; an unknown name fails every call).

`DefaultRetryInterceptor.intercept` caches a `RetryPlan` per method, then chooses a retry state: a `CircuitBreakerRetry` per `(target class, method, annotations)` key, a `PolicyRetryStateBuilder` for a named policy, or the annotation values. It dispatches on the result type of the intercepted method: publisher (a windowed circuit takes its permit when subscribed), `CompletionStage`, or synchronous, through `DefaultRetryRunner` on the scheduled executor, and publishes `RetryEvent`s. `CircuitBreakerRetry` has `OPEN`, `HALF_OPEN`, `CLOSED` states (`CircuitState`): an open circuit rethrows the last error (wrapped in `CircuitOpenException` only when `throwWrappedException`), and a failure during the half-open probe reopens it. Circuits of methods that go away on reload are dropped.

`RecoveryInterceptor` implements `@Recoverable`/`@Fallback`: it runs at `InterceptPhase.RETRY - 10`, before the retry interceptor, so a fallback is consulted only after retries are exhausted. The fallback is the `@Fallback` bean of the declaring type's API with a method of the same name and argument types; if none is found it records `FALLBACK_NOT_FOUND` on the invocation so later calls skip the lookup.

See also [HTTP stack](http-stack.md) for how the server and client use these pieces, and [Management](management.md) for health and endpoints.
