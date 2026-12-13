---
title: Development mode (dev module)
summary: The dev launcher: manifest-driven MicronautDevMain, class loader generations, in-JVM compilers, in-place reload versus restart, retained beans and sockets, request gating, access token.
order: 45
sources:
  - dev
---

# Development mode (`dev` module)

`dev` (package `io.micronaut.dev`, experimental, since 5.3.0; binary-compatibility checking starts after 5.3.0 per `dev/build.gradle.kts`) is a launcher that runs an application, watches its sources and resources, recompiles inside the same JVM and reloads the application without the build tool. Everything optional is `compileOnly`: the gate filter and error page need `http-server`, kept sockets need `http-server-netty`, kept client connections need `http-client`, the `/dev` endpoint needs `management`, and the Groovy, Kotlin/KSP, Python and JUnit Platform integrations activate only if their libraries are on the launch classpath. Runtime contracts it implements live in `inject` (`io.micronaut.context.reload`, `io.micronaut.context.watch`, see [Inject, AOP and context runtime](inject-and-context.md)). The sibling modules `dev-livereload`, `dev-test-report` and `dev-tck` exist in the build but were not examined.

## Entry point and manifest

`MicronautDevMain` (`java -cp @runtime.argfile io.micronaut.dev.MicronautDevMain --manifest build/micronaut-dev/dev.properties`, or the `micronaut.dev.manifest` system property) loads a `DevManifest`, which a build tool writes as a properties file with every key under `micronaut.dev.`; any key can be overridden by a system property of the same name, paths are relative to the manifest, and a value starting with `@` names an argument file. Keys include `main-class`, `project-dir`, `strategy` (`restart`, `reload` or `auto`), `patch-in-place`, `runtime-classpath`, `reloadable` roots, `compile-classpath`, `processor-path`, `sources.<kind>`, `resources.<name>`, `compile.mode` (`embedded`), `compile.incremental`, `compile.<lang>.output`/`options`, `compile.sibling-sources`/`sibling-output` (other modules of a multi-module build, compiled into a launcher-owned directory), `build-tool`, `retain`, `max-generations`, `requests.hold-timeout` (default 30 s), `requests.drain-timeout` (default 10 s), `requests.retain-sockets` (default true), `access-token.enabled` (default true) and `bind-loopback` (default true, written by build plugins in run mode). `DevMode.TEST` selects test mode; any other mode runs the application.

`MicronautDevMain.launch` configures logging before anything logs (`DevLogging`: Logback lives in the parent tier and would not see the application's `logback.xml`), starts the Python warm-up if relevant, creates the compilers, takes the cross-process `OutputLock`, compiles missing outputs (a clean checkout has none), creates the class loader and a `DevRuntime`, and starts the application on its own thread (`startAwaitingChange` if it fails to start, reporting the failure and waiting for the next change). The class is open for subclassing: `createCompilers`, `createClassLoader`, `launchApplication`, `relaunch` are template methods (a Pyronaut launcher overrides them). `runForStatus` returns `RUNNING (-1)` while an application runs, `0/1` in test mode for pass/fail, and `RELAUNCH (3)` when the generation budget (`max-generations`, default 50 in a native image, where retired classes are never unloaded) is spent so whoever started the process starts it again.

## Class loaders and generations

`DevClassLoader` is parent-first over the launcher's loader (which holds the runtime jars) with the live resource roots, so an edited config file or template is what a generation serves, then the reloadable roots. Each generation is a `GenerationClassLoader` over a *snapshot* of the class and resource directories taken when it is created: the build output keeps changing underneath, and a lazily resolved class must be the one that was there when the generation started. The snapshot is deleted when the generation closes or is collected. Several classes keep what lives as long as the JVM from retaining a retired generation: `GenerationMemory`, `GenerationThreads` (threads that outlive a generation must not keep it through their context class loader) and `ReactorThreads` (the threads of Reactor's schedulers get the parent tier's loader when Reactor is present).

## What happens on a change

`DevRuntime` ("the engine of development mode", one per process, found by `DevApplicationContextConfigurer` from any context) processes batches on its own thread:

```mermaid
flowchart TD
    w["File watcher<br/>quiet period 120 ms, coalescing up to 500 ms"] --> b["Batch of changed paths"]
    b --> c["Compile per language<br/>SourceCompiler per SourceKind"]
    c -->|"failed"| f["Report diagnostics, keep running generation"]
    c --> s["OutputSnapshot diff to ChangeSet"]
    s -->|"resources only"| rw["Resource watches of the running context"]
    s -->|"method bodies only and agent attached"| ip["Redefine in place"]
    s -->|"non-class output such as a Python module"| ir["InPlaceResourceReloader"]
    s -->|"config file"| cr["Refresh configuration in place"]
    s -->|"anything else"| rs["Restart on a new generation"]
```

- **Compilers**: `SourceCompiler` implementations (`JavacSourceCompiler`, `GroovySourceCompiler`, `KotlinSourceCompiler` with KSP via `KspCompilation`, `PythonSourceCompiler`) are found through `META-INF/services` and skipped if `isAvailable()` is false. By the `SourceCompiler` contract a failed compilation leaves the output directory as it was, so the previous generation keeps serving (`OutputTransaction` and `OutputLock` are in `io.micronaut.dev.compile`). Compilers keep warm state (loaded processors, a compiler session) between requests; compilations are serialized on one thread. A compiler can own "joint" languages: the Python compiler compiles the Java sources of a Python module together with it.
- **Strategy** (`DevReloadStrategy`): `RESTART` restarts for every change; `RELOAD` applies method-body-only changes in place when the instrumentation agent (`DevAgent`, attached with `DynamicAttach` if the JVM was launched without it) is present; `AUTO` (default) is `RELOAD` with the agent and `RESTART` without. The jar manifest declares `Premain-Class`, `Agent-Class` and `Can-Redefine-Classes`. `InPlaceUpdates` applies redefinitions and in-place resource patches, and a change of both (e.g. a statically compiled Python function) is applied by both or restarts.
- **Configuration**: changing a configuration file triggers a refresh in place and a restart only when the refresh cannot apply it; `ConfigurationStaleness` decides whether the running generation still holds a stale value.
- **Failure**: a failed compile or a failed start is reported (`CompileFailure`, `StartFailures`), and the next change launches a new attempt.

### Retention and requests across a restart

- `BeanRetentionPolicy`/`RetentionCriteria` decide which singletons survive: `DefaultBeanContext.stopRetaining(predicate)` stops a context and returns the retained registrations, and the next context adopts them. `ManifestRetentionPolicy` retains beans whose type `micronaut.dev.retain` names, and another policy can still refuse them. `RetainedBeans.isStale` never retains a bean whose definition or class belongs to a `GenerationClassLoader`. Retained beans pass to the generation after a failed one, so fixing a typo does not pay for a new connection pool.
- `RestartRequests` implements `RequestAdmission`: a request that arrives during a batch waits for it (up to the hold timeout, then `503` with `Retry-After`), requests in flight on a stopping generation finish on it (up to the drain timeout), and the servers' listening sockets stay bound across generations (`DevRetainedServerSockets`, `DevServerSockets`), as do Netty event loop groups and client connections (`DevEventLoopGroups`, `DevClientConnections`), so a connection made during a restart waits instead of being refused.
- `DevRouter` and `DevRouteLimits` in `io.micronaut.dev.http` also take part (the reflection allow-list says `DevRouter` checks classes redefined in place for located routes, whose tables the router keeps per instance); their logic was not read.

## HTTP guard filters

- `DevGateFilter` (`@ServerFilter("/**")`, `@DevelopmentActive`, runs at `ServerFilterPhase.SECURITY.after()`): holds requests during a reload through `RequestAdmission`, and while the last compilation failed answers with the diagnostics, a page for browsers (`DevErrorPage`) or a structured `503` for others, only for requests allowed to see them; others are told compilation failed and to look at the console. The `/dev` endpoint is never answered with the failure, so reloading through it stays possible.
- `DevAccessFilter` guards the `/dev` endpoint and the Control Panel path (`micronaut.control-panel.path`): the request must name an allowed host (`DevAccess.allowsHost`, same rule as `micronaut.server.allowed-hosts-on-loopback`, otherwise `403`) and carry the launch's access token in a cookie or the token header (otherwise `401`). The launcher logs a link ending in `?token=...`; following it sets the cookie and redirects. Routes of the application at other paths pass.
- `LiveReloadScriptFilter` and the `io.micronaut.dev.livereload` package (`LiveReloadServer`, `DefaultLiveReloadTrigger`, `LiveReloadScript`) provide browser live reload (read by name only).

## Test mode

With `DevMode.TEST`, `DevRuntime.startTests` runs tests through `JUnitPlatformTestRunner` (the JUnit Platform launcher must be on the classpath) in the same generation machinery: `TestSession`, `TestRunRequest`, `TestSelection`, result types and `JUnitXmlReportWriter`. `micronaut.dev.test.once` runs the tests once and exits with `0` or `1`. On a terminal `TestConsole` reads keys: space reruns, `a` runs all, `f` the failures, `w` toggles watching, `q` quits.

## Reflection policy

`dev/build.gradle.kts` lists the only classes allowed to load classes, instrument or parse names reflectively (`GenerationClassLoader`, `DevClassLoader`, the compiler plugin loader, `DevRuntime`, `InPlaceUpdates`, `DevRouter`, `PythonWarmUp`, ...); `MicronautDevMain.launchApplication` suppresses the check for the one reflective call of the application's `main`.
