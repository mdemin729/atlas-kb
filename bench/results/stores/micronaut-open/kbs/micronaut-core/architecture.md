---
title: Architecture
summary: Module map of the micronaut-core Gradle multi-project build, how compile-time processing and the runtime split, and the design decisions behind them.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - inject/build.gradle.kts
  - core-processor/build.gradle.kts
  - http-server-netty/build.gradle.kts
  - http-client/build.gradle.kts
  - README.md
---

# Architecture

`micronaut-core` is a **library monorepo**: one Gradle multi-project build (`rootProject.name = 'micronaut-parent'`, `settings.gradle`) that publishes about 50 JVM artifacts of the Micronaut Framework, version `5.3.0` (`gradle.properties`). There is no deployable service. Applications consume the artifacts.

## Context view

```mermaid
flowchart LR
    dev["Application developer"]
    subgraph core["micronaut-core (this repo)"]
        proc["Compile-time processors<br/>inject-java / inject-groovy / inject-kotlin / inject-python"]
        rt["Runtime<br/>inject, aop, context, router, http-*"]
    end
    app["User application (JVM or GraalVM native image)"]
    netty["Netty 4.2"]
    jackson["Jackson 3 / micronaut-serde"]
    graal["GraalVM / GraalPy"]
    mvn["Maven Central / Micronaut modules"]
    dev -->|"writes code"| app
    proc -->|"generates bean definitions"| app
    app -->|"links against"| rt
    rt --> netty
    rt -.->|"optional"| jackson
    rt -.->|"optional"| graal
    core -->|"publishes artifacts"| mvn
```

External systems at runtime are only libraries (Netty, Reactor, Jackson, GraalPy) and whatever the host application talks to via the HTTP client. Other Micronaut repositories (micronaut-data, micronaut-serde, micronaut-validation, micronaut-test, micronaut-sourcegen) build on this one or are used by its tests/build (`gradle/libs.versions.toml`).

## Core idea

The README states the central design: framework infrastructure is **pre-computed at compile time** (no runtime bytecode generation, minimal reflection and proxies). Annotation processors generate `BeanDefinition` classes, `ExecutableMethod` dispatchers, AOP proxies and introspections. The runtime then only loads and wires these. Reflection is policed in the build: each module declares a `noReflection { allowIn(...) }` block listing the few classes permitted to use reflection (e.g. `inject/build.gradle.kts`, `http-server-netty/build.gradle.kts`).

## Containers / module groups

```mermaid
flowchart TD
    core["core, core-reactive, core-bom"]
    inject["inject (BeanContext, ApplicationContext)"]
    aop["aop"]
    cproc["core-processor (visitor API + bytecode writer)"]
    ij["inject-java / inject-groovy / inject-kotlin / inject-python"]
    ctx["context (Micronaut.run, scheduling, logging)"]
    http["http, http-server, router, http-netty"]
    hsn["http-server-netty"]
    hc["http-client-core, http-client (Netty), http-client-jdk"]
    mgmt["management, discovery-core, retry"]
    inject --> core
    aop --> inject
    cproc --> inject
    cproc --> aop
    ij --> cproc
    ctx --> inject
    ctx --> aop
    http --> ctx
    hsn --> http
    hc --> ctx
    mgmt --> http
```

| Group | Modules | Role |
|---|---|---|
| Foundation | `core`, `core-reactive`, `core-bom`, `json-core`, `buffer-netty`, `reflection`, `graal` | Utilities, annotation metadata API, conversion, reactive helpers, BOM, GraalVM native-image support |
| DI and AOP | `inject`, `aop` | `io.micronaut.context.*` bean container, `io.micronaut.aop.*` interceptors. See [runtime-context](components/runtime-context.md) |
| Compile time | `core-processor`, `inject-java`, `inject-groovy`, `inject-kotlin`, `inject-python`, `inject-java-helper*`, `*-test` | Annotation processors and AST transformers per language. See [compile-time-processing](components/compile-time-processing.md) |
| Application runtime | `context`, `runtime`, `runtime-osx`, `function*`, `messaging`, `module-info*` | `Micronaut.run`, scheduling, logging, serverless functions |
| HTTP | `http`, `router`, `http-server`, `http-server-netty`, `http-netty`, `http-netty-http3`, `http-client-core`, `http-client`, `http-client-jdk`, `http-validation`, `websocket` | See [http-server](components/http-server.md) and [http-client](components/http-client.md) |
| Operations | `management`, `discovery-core`, `retry` | Endpoints, health, discovery SPI, retry/circuit breaker. See [management](components/management.md) |
| JSON | `jackson-core`, `jackson-databind` | Jackson integration (Jackson 3 `tools.jackson`) |
| Python | `context-python`, `context-python-netty`, `inject-python` | GraalPy integration. See [python-support](components/python-support.md) |
| Dev tooling | `dev`, `dev-livereload`, `dev-test-report`, `dev-tck` | Developer-time reloading and reporting (not examined in detail) |
| TCKs | `http-tck`, `http-server-tck`, `http-client-tck` | Shared conformance tests run against each implementation |
| Tests/benchmarks | `test-suite*`, `test-utils`, `benchmarks` | Integration suites (Java, Kotlin, Groovy, Python, Logback, GraalVM) |

## Key design decisions

- **Compile-time DI** instead of runtime scanning: keeps startup fast and native-image friendly. Consequence: every consumer module needs `annotationProcessor(projects.micronautInjectJava)` (see `http-client/build.gradle.kts:23`).
- **Language-neutral visitor model**: `core-processor` defines `ClassElement`/`MethodElement` abstractions, so Java (`javax.annotation.processing`), Groovy (AST), Kotlin (KSP) and Python front ends produce the same bean definitions. `inject-java` registers its processors in `META-INF/services/javax.annotation.processing.Processor`.
- **Pluggable HTTP implementations**: server contracts in `http-server`, implementation in `http-server-netty`; client contracts in `http-client-core` with Netty (`http-client`) and JDK (`http-client-jdk`) implementations. TCK modules and `test-suite-*-tck-*` projects enforce identical behaviour.
- **Optional dependencies are `compileOnly`** (Jackson, WebSocket, HTTP/3 in `http-server-netty`), enabled via `@Requires` conditions at runtime.
- **API stability**: semantic versioning; `@Experimental`/`@Internal` in `io.micronaut.core.annotation` are excluded; binary-compat reports are produced in CI (`.github/workflows/gradle.yml`).
- **Standardised project names**: `useStandardizedProjectNames = true` in `settings.gradle`, so directory `http-server-netty` becomes artifact `micronaut-http-server-netty` (accessor `projects.micronautHttpServerNetty`). Group id `io.micronaut` is inferred from excludes in build files, not read from a publishing block.

## Directory layout

Each module follows `src/main/java`, `src/test/{java,groovy,kotlin}`. Shared build logic is in `buildSrc/` and the external `io.micronaut.build.shared.settings` plugin (`settings.gradle`). Versions are in `gradle/libs.versions.toml`. `.github/` holds workflows; `.agents/`, `.clinerules/` hold AI-assistant guidance for contributors. See [development](development.md).
