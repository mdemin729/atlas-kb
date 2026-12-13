---
title: Dev mode (dev, dev-livereload, dev-test-report, runtime-osx)
summary: The experimental reloading launcher MicronautDevMain — its manifest, file watching, embedded incremental compilers, in-place class redefinition vs generation restarts, retained beans, the dev endpoint, access token and LiveReload.
order: 90
sources:
  - src/main/docs/guide/devMode.adoc
  - src/main/docs/guide/devMode/devModeLaunch.adoc
  - src/main/docs/guide/devMode/devModeReload.adoc
  - dev/src/main/java/io/micronaut/dev
  - dev/src/main/java/io/micronaut/dev/management/DevEndpoint.java
  - runtime-osx/build.gradle.kts
  - dev-livereload/build.gradle.kts
---

# Dev mode (dev, dev-livereload, dev-test-report, runtime-osx)

`micronaut-dev` runs an application so that source changes take effect **without restarting the JVM**. The module is experimental (`src/main/docs/guide/devMode.adoc`). The build plugins start it with `./gradlew mnDev`, `mvn mn:dev` or `pyronaut dev`. The same runtime runs tests continuously with `mnTest`, `mn:test` or `pyronaut test -t`. The plugins themselves live in other repositories.

| Module | Role |
|---|---|
| `dev` | Launcher `io.micronaut.dev.MicronautDevMain`, file watching (`DevFileWatcher`, `DevWatchService`, `PollingWatchService`, `FsEventsWatchService`), compilers (`Compilations`, `CompileRound`), in-place updates (`InPlaceUpdates`, `ClassFileReplacement`), restarts (`ApplicationLauncher`, `RetainedBeans`, `KeptBeanRestarter`), access control (`DevAccess`), `DevApplicationContextConfigurer`, `management.DevEndpoint`, continuous testing (`TestSession`) |
| `dev-livereload` | LiveReload server on port 35729 plus an event channel; depends on `netty-codec-http` |
| `dev-test-report` | Test report pages served through LiveReload |
| `dev-tck` | `ReloadHarness` and the reload test kit |
| `runtime-osx` | macOS FSEvents watcher using `io.methvin:directory-watcher` (`runtime-osx/build.gradle.kts`) |

## Launch

```bash
java -cp @build/micronaut-dev/runtime.argfile io.micronaut.dev.MicronautDevMain --manifest build/micronaut-dev/dev.properties
```

The **manifest** is a `java.util.Properties` file written by the build tool. It contains:

- `micronaut.dev.main-class`;
- the reloadable class and resource directories;
- the compile and processor classpaths;
- source directories per language (`micronaut.dev.sources.<java|kotlin|groovy|python>`);
- resource directories by kind;
- compiler options.

Every `micronaut.dev.*` key can be overridden by a system property (`devModeLaunch.adoc`).

The launch classpath holds the framework and libraries. The project's own classes form a **reloadable tier**, loaded by a fresh class loader per *generation*. The launcher snapshots each generation into `build/micronaut-dev/generations`. `DevApplicationContextConfigurer` gives the application context:

- the reloadable loader;
- the `dev` environment;
- `micronaut.dev.enabled=true`;
- the beans retained from the previous generation.

## What a change does

```mermaid
stateDiagram-v2
  [*] --> Watching
  Watching --> Compiling: files saved (one batch)
  Compiling --> Watching: compile error - logged, shown in browser
  Compiling --> InPlace: only method bodies changed
  Compiling --> PythonPatch: only Python module bodies changed
  Compiling --> Restart: structure or generated classes changed
  InPlace --> Watching: classes redefined via -javaagent
  PythonPatch --> Watching: InPlaceResourceReloader patches GraalPy contexts
  Restart --> Watching: new generation started, retained beans adopted
  Restart --> Relaunch: generation budget exhausted
  Relaunch --> [*]: exit status 3
```

- **Compilation** is incremental per language (`devModeLaunch.adoc`, "Compilers"):
  - Java uses the JDK `javac` with the annotation processors. The processor class loader is kept between compilations unless `micronaut.dev.compile.retain-processors=false`.
  - Groovy uses the project's own Groovy.
  - Kotlin uses the Kotlin Build Tools API, requires 2.4+, and runs KSP first.
  - Python uses `PyronautCompiler`.

  Output goes to staging and replaces the class output only on success. `micronaut.dev.compile.mode=build-tool` lets Gradle or Maven compile instead; the launcher then watches a trigger file.
- **In place.** With `micronaut.dev.strategy=auto` (the default) or `reload`, a body-only edit is redefined through the JVM agent. The agent is `micronaut-dev` itself, launched with `-javaagent` (`devModeReload.adoc`). Changes to constructors, field initialisers or static initialisers force a restart.
- **Restart.** The old context publishes `ClassChangeEvent` and stops. Singletons chosen by a `BeanRetentionPolicy` (for example `micronaut.dev.retain=javax.sql.DataSource`) are kept. A new loader generation runs the application's `main` again, and `ReloadCompletedEvent` is published to the new context. The DI runtime tracks a bean dependency graph in dev mode for this purpose (see [DI runtime](di-runtime.md)).
- **Requests during reloads** are held, and answered with 503 plus `Retry-After` after `micronaut.dev.requests.hold-timeout` (default 30 s). In-flight requests are drained for up to `micronaut.dev.requests.drain-timeout` (default 10 s). Listening sockets stay bound across generations (`RetainedServerSockets` in the Netty server).
- **Generation budget.** `micronaut.dev.max-generations` is unlimited on the JVM and 50 in a native image (`DevManifest.NATIVE_MAX_GENERATIONS`). When the budget is spent, the launcher exits with status `3` (`MicronautDevMain.RELAUNCH`) so that its caller restarts it.

## File watching

| Platform | Mechanism |
|---|---|
| macOS with `micronaut-runtime-osx` | Native FSEvents |
| macOS without it, or a native image | Directory comparison every 250 ms |
| Linux, Windows | JDK `WatchService` (inotify / `ReadDirectoryChangesW`) |

On file systems that do not notify (some network mounts and container bind mounts), use `POST /dev/reload`.

## Dev endpoint and security

`DevEndpoint` (`dev/.../management/DevEndpoint.java`) is `@Endpoint(id = "dev")`, `@DevelopmentActive`, and requires the management module.

- `GET /dev` reports the generation, strategy, reloading flag, retained count, watched roots, LiveReload port and last failure (lines 93-104).
- `POST /dev/{action}` accepts only `reload`. It returns 403 unless the request is JSON and comes from the server's own origin (lines 114-125).

Security measures (`devModeLaunch.adoc`, "Security"):

- **Access token.** A random 256-bit token is created per launch and printed once in the startup note. Opening the link sets an `HttpOnly`, `SameSite=Strict` cookie. Non-browser clients send the `X-Micronaut-Dev-Token` header instead. Requests without either get 401. The token is compared in constant time. `micronaut.dev.access-token.enabled=false` turns it off.
- **Allowed hosts.** Dev pages answer only `localhost`, `*.localhost` and loopback addresses, plus any names in `micronaut.server.allowed-hosts-on-loopback`.
- **Loopback binding.** In run mode the launcher sets `micronaut.server.host=localhost` at the lowest precedence. `micronaut.dev.bind-loopback=false` disables this.
- **LiveReload** listens on loopback only. It accepts native clients, browser extensions, local origins and the origins listed in `micronaut.dev.livereload.allowed-origins`.

## LiveReload

Adding `micronaut-dev-livereload` to the dev runtime classpath starts the server; no other switch is needed. Pages get the client script injected before `</body>`, unless they set a Content-Security-Policy. `LiveReloadServer.serve(prefix, dir)` mounts other pages, such as the test report. `LiveReloadServer.publish(topic, json)` sends events on `ws://localhost:35729/micronaut-dev/events?topic=<topic>`. Components reach the server through `DevRuntime.current().liveReload()`.
