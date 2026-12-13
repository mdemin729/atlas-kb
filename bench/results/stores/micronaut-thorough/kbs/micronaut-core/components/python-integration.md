---
title: Python integration (GraalPy, experimental)
summary: context-python runtime: GraalPy context factory, primary context plus a pool sized from processors, asyncio event-loop contexts, Java/Python interop, runtime proxies and the pool endpoint.
order: 60
sources:
  - context-python
  - settings.gradle
  - gradle.properties
---

# Python integration (GraalPy, experimental)

## What it is

`context-python` (package `io.micronaut.context.python`) is `@Experimental` and enabled unless `micronaut.python.enabled` (`PythonConfiguration.ENABLED_PROPERTY`, prefix `micronaut.python`) is `false`. It embeds GraalPy (`libs.managed.graalpy`, `graalpy.embedding`, `polyglot.tools`; version `graalpyVersion=25.6.5.1` in `gradle.properties`) so that Python classes compiled by [`inject-python`](python-compiler.md) run as Micronaut beans. Related modules: `context-python-netty`, `inject-python`, `inject-python-test`, and test suites `test-suite-python`, `test-suite-python-corpus`, `test-suite-dev-python`. Binary-compatibility checking starts after 5.2.0.

The compile-time side writes Java stubs plus a GraalPy virtual file system under `GRAALPY-VFS/micronaut-application` (`APPLICATION_PATH = "META-INF/GRAALPY-VFS/micronaut-application"` at run time, `__main__.py` as the internal launcher, `main.py` as the application's own main, generated class `pyronaut_application.PyronautMain`); this module loads it.

## Main parts

| Area | Classes |
|---|---|
| Context lifecycle | `GraalPyContextFactory` (`@Factory`: engine, host access, primary `Context`; also a `BeanDestroyedEventListener<Context>` and `GracefulShutdownCapable`), `GraalPyEngineFactory`, `GraalPyWarmEngine`, `GraalPyContextConfiguration`, `GraalPyContextCustomizer(s)`, `GraalPyHostAccessFactory`, `PythonContextRegistry`, `PythonApplicationRuntime`, `PythonContextRuntime` |
| Pooling | `PythonPool`, `PythonPoolConfiguration`, `PythonPooledInstance`, `PythonPooledRuntime`, `PythonPoolStatistics`, `@ContextPooled`; endpoint `PythonPoolEndpoint` |
| Event loop and asyncio | `PythonEventLoop`, `PythonEventLoopProvider`, `PythonEventLoopBeans`, `PythonAsyncioRuntime`, `PythonAsyncioStreams`, `PythonPublishers`, `PythonReactiveContext` (Reactor types used only if present) |
| Interop and conversion | `PythonInterop`, `PythonConversion`, `PolyglotValueConverter`, `PythonCoercion`, `ValueCoercible(s)`, `PythonMapView`/`PythonListView`/`PythonCollectionView`, `PythonHttpConversion`, `PythonHostMembers`, `PythonJavaInstanceMembers` |
| Annotations | `@PythonApplication`, `@PythonClass`, `@PythonModule`, `@CompileStatic`, `@TypeChecked`, `@EventLoopSafe`, `@PythonDateTime` |
| AOP | `aop.PythonProxyCreator` (`@Singleton`, a `RuntimeProxyCreator` that creates Micronaut proxies backed by GraalPy values), `aop.StaticAdvice` |
| Dev mode | `PythonInPlaceReloader` (patches Python changes without a restart), see [Development mode](dev-mode.md) |

## The primary context and the pool

`GraalPyContextFactory` creates the shared GraalPy `Engine`, a `HostAccess` policy and the **primary** `Context` (all three beans are qualified `@Named(PythonContextRuntime.PYTHON)`), loads the application module from the VFS and registers the Java/Python bridges. After that every `java.lang.Object` that Python receives gets a registered interop type (`MicronautJavaObject`) whose `__getattr__` resolves what plain host interop does not: trailing-underscore aliases for members named after Python keywords (`builder.from_(...)`), public methods inherited from non-public superclasses (`PythonHostMembers`), and snake_case methods and getter-style properties that the compiler recorded for referenced Java types (`PythonJavaInstanceMembers`); every Java `Exception` is also a Python `Exception`, and every `CompletionStage` and Reactive Streams `Publisher` is awaitable (`PythonAsyncioRuntime.awaitJava`).

`PythonPool` (`@Singleton @Context`, internal) coordinates the contexts:

- The primary context is created synchronously and is **not** part of the pool; it serves non-pooled operations (`PythonContextRuntime.getContext()`).
- Pooled contexts share the engine and host access and are created lazily when generated bridge calls borrow one, except the pre-started ones, which a background thread (`python-pool-prestart`) creates after the `StartupEvent`.
- Default size when `micronaut.python.pool.size` is `0`: `min(8, max(2, availableProcessors / 2))` (`PythonPool.defaultSizeForProcessors`). The Javadoc of `PythonPoolConfiguration.size` says "divided by four"; the code divides by two (`PROCESSORS_PER_CONTEXT = 2`).
- `micronaut.python.pool.prestart` defaults to 1, or 0 in the `test` environment; at most `size` are created. `warn-wait` (default 2 s; zero or negative turns it off) logs a warning when a borrow waits longer. `max-event-loop-contexts` (0 = every Netty event loop gets a dedicated asyncio context) limits event-loop contexts; loops beyond the cap run Python through the shared pool and block while a coroutine runs. `enabled=false` makes the target size 0. `ignoreDependencies` is read at compile time only (the compiler option `micronaut.python.pool.ignoreDependencies`).
- Per-script injections (`scriptInjections`, an `injectionVersion`) are applied lazily to each context that is behind; statistics (`borrows`, `waits`, total and max wait) feed `PythonPoolStatistics`.
- The pool implements `GracefulShutdownCapable` and `Ordered` with `LOWEST_PRECEDENCE`, and listens for destruction of the `Context` beans.

`PythonPoolEndpoint` (`@Endpoint(id = "pythonpool", defaultEnabled = true, defaultSensitive = true)`, only if `Endpoint` is on the classpath) serves the statistics at `/pythonpool`; set `endpoints.pythonpool.sensitive=false` to expose it without authentication.

## Asyncio on event loops

`PythonEventLoop` is the contract that lets Micronaut drive Python asyncio tasks: `inEventLoop()`, `execute(Runnable)`, `schedule(...)`, `executeCallback(Value)` (a loop owning a GraalPy context runs the callback inside an execution frame, so shutdown waits for `call_soon` callbacks; the `PropagatedContext` is *not* captured there, because the asyncio task keeps it in its `contextvars`) and `time()` (the monotonic time base for asyncio). `PythonPool` keeps one dedicated context per `PythonEventLoop` (`eventLoopContexts`); the Netty-specific loop implementation is expected in the `context-python-netty` module, which was not read.

## Build specifics

`context-python` compiles the Python sources in `src/main/resources/META-INF/GRAALPY-VFS/micronaut-application` into bytecode with the `compileVfsPythonBytecode` task (`PythonVfsBytecodeCompile`) using `inject-python` on a dedicated `pyronautBytecodeCompiler` configuration, replacing the raw sources in `processResources`. `inject-python` does the same for its own driver scripts (see [Python compiler](python-compiler.md)). Tests run with a 2 GB heap and a 30 minute timeout. CI uses `.github/workflows/python.yml` (sharded by `python-ci-shards=2`) and `python-static-compilation.yml`.
