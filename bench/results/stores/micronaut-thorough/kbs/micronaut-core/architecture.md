---
title: Architecture
summary: Module map of the micronaut-core Gradle monorepo, how compile-time processing and runtime modules depend on each other, and the design decisions behind them.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - README.md
  - core-bom/build.gradle.kts
  - inject/build.gradle.kts
  - core-processor/build.gradle.kts
  - http-server-netty/build.gradle.kts
  - http-client/build.gradle.kts
  - inject-java/src/main/resources/META-INF/services/javax.annotation.processing.Processor
---

# Architecture

## Context view

`micronaut-core` (Gradle root project `micronaut-parent`, group `io.micronaut`, version `5.3.0` per `gradle.properties`) is the core of the Micronaut Framework. It is a library monorepo, not a deployable service: its output is a set of Maven artifacts that application developers and other Micronaut projects (modules such as micronaut-data, micronaut-security, etc.) depend on.

```mermaid
flowchart LR
    dev["Application developer"]
    ext["Other Micronaut projects (data, security, ...)"]
    subgraph core["micronaut-core monorepo"]
        proc["Compile-time processors"]
        rt["Runtime modules"]
    end
    app["User application (JVM)"]
    netty["Netty / Reactor / Jackson"]
    graal["GraalVM native-image and GraalPy"]
    maven["Maven Central / Sonatype"]
    dev -->|"writes code, annotations"| proc
    proc -->|"generates bean definitions"| app
    rt -->|"runs inside"| app
    ext -->|"depend on artifacts"| rt
    rt --> netty
    rt -.-> graal
    core -->|"published to"| maven
```

Consumers use the `io.micronaut:micronaut-*` artifacts. The `core-bom` module builds the BOM that pins versions of these artifacts and third-party libraries (`core-bom/build.gradle.kts`).

## Container / module view

The central idea (README): infrastructure such as dependency injection and AOP is *pre-computed at compile time*, so little reflection, no runtime proxies and no runtime bytecode generation are needed. This splits the repo into a **build-time half** and a **run-time half**.

```mermaid
flowchart TD
    subgraph buildtime["Build time (annotation processors / compiler plugins)"]
        coreProc["core-processor"]
        injJava["inject-java"]
        injKt["inject-kotlin (KSP)"]
        injGroovy["inject-groovy (AST transforms)"]
        injPy["inject-python"]
        graalMod["graal"]
    end
    subgraph runtime["Run time"]
        core["core"]
        aop["aop"]
        inject["inject"]
        context["context"]
        http["http"]
        router["router"]
        httpServer["http-server"]
        httpNetty["http-netty"]
        serverNetty["http-server-netty"]
        clientNetty["http-client"]
        mgmt["management"]
    end
    injJava --> coreProc
    injKt --> coreProc
    injGroovy --> coreProc
    injPy --> coreProc
    coreProc --> inject
    coreProc --> aop
    inject --> core
    aop --> inject
    context --> inject
    http --> core
    router --> http
    httpServer --> router
    serverNetty --> httpServer
    serverNetty --> httpNetty
    clientNetty --> httpNetty
    clientNetty --> context
    mgmt --> httpServer
```

(Edges mean "depends on", simplified; exact dependencies are in each `build.gradle.kts`. For example `inject` has `api(projects.micronautCore)` and `core-processor` has `api(projects.micronautInject)` and `api(projects.micronautAop)`.)

### Module groups

| Group | Modules | Role |
|---|---|---|
| Foundation | `core`, `core-reactive`, `json-core`, `jackson-core`, `jackson-databind`, `reflection`, `buffer-netty` | Utilities, type conversion, annotation metadata, bean introspection, reactive helpers, JSON abstraction (Jackson-based impl) |
| DI / AOP | `inject`, `aop`, `context`, `context-propagation`, `retry` | `BeanContext`/`ApplicationContext`, `Environment`, scopes, events, scheduling, interceptors, `@Retryable`/circuit breaker |
| Compile-time | `core-processor`, `inject-java`, `inject-kotlin`, `inject-groovy`, `inject-python`, `inject-java-helper`, `inject-java-helper2`, `graal`, `module-info`, `module-info-runtime` | Language-neutral AST model and visitors plus per-language front ends that emit bean definitions |
| HTTP | `http`, `router`, `http-server`, `http-server-netty`, `http-client-core`, `http-client`, `http-client-jdk`, `http-netty`, `http-netty-http3`, `http-validation`, `websocket` | HTTP abstractions, routing, Netty server/client, JDK client, HTTP/3, WebSocket |
| Platform | `management`, `discovery-core`, `function`, `function-web`, `function-client`, `messaging`, `runtime`, `runtime-osx` | Endpoints and health, discovery/config client SPIs, serverless functions, messaging annotations, `Micronaut.run` entry point |
| Dev mode | `dev`, `dev-livereload`, `dev-test-report`, `dev-tck` | File watching, recompilation and live reload |
| Python (experimental) | `context-python`, `context-python-netty`, `inject-python`, `inject-python-test` | GraalPy-based Python execution inside the application context |
| Testing | `inject-test-utils`, `inject-java-test`, `inject-groovy-test`, `inject-kotlin-test`, `http-tck`, `http-server-tck`, `http-client-tck`, `test-utils`, `test-suite*` | TCKs shared by server/client implementations and integration suites |
| Packaging | `core-bom`, `benchmarks` | BOM; JMH benchmarks (excluded from the BOM) |

## Key design decisions

- **Compile-time DI/AOP.** `inject-java` registers processors such as `BeanDefinitionInjectProcessor`, `TypeElementVisitorProcessor` and `AggregatingTypeElementVisitorProcessor` via `inject-java/src/main/resources/META-INF/services/javax.annotation.processing.Processor`. All language front ends share `core-processor`, which models source elements (`io.micronaut.inject.ast`) and writes bytecode via `micronaut-sourcegen` (`mnSourcegen.micronaut.sourcegen.bytecode.writer` and ASM in `core-processor/build.gradle.kts`).
- **Reflection is policed.** Most modules declare a `noReflection { allowIn(...) }` block listing the only classes allowed to use reflection categories (e.g. `inject/build.gradle.kts`, `http-server-netty/build.gradle.kts`). New reflection use requires an explicit allow-list entry.
- **Netty is the default transport but isolated.** `http-server`, `http-client-core` and `router` are transport-neutral; `http-netty` holds shared Netty glue, and `http-server-netty`/`http-client` are the Netty implementations. `http-client-jdk` is an alternative client based on `java.net.http`. TCK modules (`http-server-tck`, `http-client-tck`) with `test-suite-*-tck-*` runners keep implementations behaviourally aligned.
- **Optional features are `compileOnly`.** e.g. `http-server-netty` has `compileOnly` on `websocket`, `jackson-databind`, `http-netty-http3`; features activate when classes are present on the classpath.
- **Binary compatibility and annotations.** Per README, classes annotated `@Experimental` or `@Internal` (package `io.micronaut.core.annotation`) are excluded from the semver public API. `context-python` is `@Experimental` and binary-compat checks start after 5.2.0.
- **Shared build logic** comes from external plugins (`io.micronaut.build.shared.settings` 8.2.5 in `settings.gradle`; convention plugins `io.micronaut.build.internal.convention-library`, `...-core-library`, `...bom`) plus a local `buildSrc`.

## Directory layout

Every Gradle module is a top-level directory named in `settings.gradle`. Project accessors are standardized to `projects.micronaut<Name>` (`useStandardizedProjectNames`), while `test-*` and `benchmarks` keep their names. Source sits under `<module>/src/main/{java,kotlin,groovy}`; packages are `io.micronaut.*` (e.g. router is `io.micronaut.web.router`, management is `io.micronaut.management`, discovery is `io.micronaut.discovery` and `io.micronaut.health`). Other top-level items: `buildSrc/`, `.github/workflows/`, `.agents/skills`, `GRAAL.md`, `RELEASE.adoc`, `ROADMAP.adoc`.

## Coverage

Which wiki page describes which top-level directory. Directories not listed here (for example `core-bom`, `benchmarks`, `buildSrc`, the `test-suite-*` runners other than the TCK runners, `inject-kotlin`, `inject-groovy`, `websocket`, `function*`, `messaging`, `runtime`, `json-core`, `jackson-*`) have no page of their own and were not examined in depth; their role is only the one given in the module-group table above.

| Directory | Page |
|---|---|
| `core`, `core-reactive` | [Inject, AOP and context runtime](components/inject-and-context.md) |
| `inject`, `aop`, `context`, `context-propagation`, `retry` | [Inject, AOP and context runtime](components/inject-and-context.md) |
| `core-processor`, `inject-java`, `graal` | [Compile-time processing](components/compile-time-processing.md) |
| `inject` (generated-code contract) | [Compile-time processing](components/compile-time-processing.md) |
| `inject-python` | [Python compiler](components/python-compiler.md) |
| `context-python`, `context-python-netty` | [Python integration](components/python-integration.md) |
| `http` | [HTTP core](components/http-core.md) |
| `router`, `http-server-netty`, `http-client`, `http-client-jdk` | [HTTP stack](components/http-stack.md) |
| `http-server` | [HTTP server](components/http-server.md) |
| `http-client-core` | [HTTP client core](components/http-client-core.md) |
| `http-tck`, `http-server-tck`, `test-suite-http-server-tck-*`, `test-suite-http2-server-tck-netty` | [HTTP server TCK](components/http-server-tck.md) |
| `management`, `discovery-core`, `function*` | [Management, discovery and functions](components/management.md) |
| `dev` (`dev-livereload`, `dev-test-report`, `dev-tck` only mentioned) | [Development mode](components/dev-mode.md) |

See also: [Compile-time processing](components/compile-time-processing.md), [Python compiler](components/python-compiler.md), [Inject and context](components/inject-and-context.md), [HTTP stack](components/http-stack.md), [HTTP core](components/http-core.md), [HTTP server](components/http-server.md), [HTTP client core](components/http-client-core.md), [HTTP server TCK](components/http-server-tck.md), [Management](components/management.md), [Python integration](components/python-integration.md), [Development mode](components/dev-mode.md), [Development](development.md).
