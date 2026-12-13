---
title: Micronaut Core knowledge base
summary: Micronaut Framework core — JVM libraries for compile-time dependency injection, AOP, configuration, Netty HTTP server and client, management endpoints, Python (GraalPy) beans and dev-mode reloading.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
---

# Micronaut Core knowledge base

`micronaut-core` (version 5.3.0, group `io.micronaut`) contains the core of the **Micronaut Framework**, a JVM framework for building modular, testable applications in Java, Kotlin, Groovy and, experimentally, Python. It provides dependency injection and inversion of control, aspect-oriented programming, configuration, an HTTP server and client, service-discovery abstractions, and management endpoints (`README.md`).

The main idea is that **framework infrastructure is computed at compile time**. Annotation processors write bean definitions, method dispatchers, introspections and AOP proxies as bytecode. The runtime then works with no reflection, no runtime proxies and no runtime bytecode generation. This gives fast startup, low memory use and good fit with GraalVM native images. The build enforces the no-reflection rule class by class.

The repository is a Gradle multi-project build of about 50 published libraries plus test suites, TCKs and benchmarks. It runs no service itself; applications and sibling Micronaut projects consume its artifacts from Maven Central. Release 5.3.0 adds two security features, a host check on loopback listeners and same-origin checks on endpoints. It also continues the experimental Python support ("Pyronaut", compiled onto GraalPy) and the dev-mode reloading launcher.

**Main technologies:** Java 25 (GraalVM), Gradle with shared Micronaut build plugins, ASM through `micronaut-sourcegen`, Netty 4.2 (HTTP/1.1, HTTP/2, HTTP/3/QUIC), Reactor and Reactive Streams, Jackson 3 (`tools.jackson`), GraalPy 25.6, KSP and Groovy for language front-ends, Spock and JUnit 5 for tests.

```mermaid
flowchart LR
  devs["Application developers"]
  build["Gradle / Maven / pyronaut build"]
  subgraph core["micronaut-core"]
    proc["Processors<br/>inject-java, -kotlin, -groovy, -python"]
    runtime["Runtime<br/>inject, aop, context"]
    web["HTTP<br/>router, http-server-netty, http-client"]
    ops["management, dev, context-python"]
  end
  app["Micronaut application"]
  users["HTTP clients"]
  remote["Remote services"]
  maven["Maven Central"]

  devs --> build --> proc
  proc -->|"generated beans"| app
  runtime --> app
  web --> app
  ops --> app
  users --> app
  app --> remote
  core -->|"published"| maven
```

## Pages

- [Architecture](architecture.md): C4-style view of micronaut-core. Covers compile-time bean generation, the runtime bean context, the HTTP stack, the Python and dev-mode subsystems, and how Gradle modules map to them.
- [Interfaces](interfaces.md): What crosses the micronaut-core boundary. Covers published io.micronaut Maven artifacts, built-in management and dev HTTP endpoints, launcher commands, and the libraries and configuration it consumes.
- [Runtime flows](flows.md): Sequence diagrams for the key scenarios: compiling a bean and starting an application, serving an HTTP request through Netty, calling a declarative @Client, a dev-mode reload, and invoking a Python bean.
- [DI runtime (core, inject, aop, context)](components/di-runtime.md): How the runtime bean container works. Covers BeanContext/ApplicationContext startup, soft-loaded bean definition references, qualifiers, scopes, AOP interceptor chains, environment and configuration, scheduling and events.
- [Annotation processing](components/annotation-processing.md): How Java, Kotlin, Groovy and Python sources become generated bean definitions, $Exec dispatchers, introspections and AOP proxies. Covers the AST layer, creator switchboard and bytecode writers in core-processor.
- [HTTP server](components/http-server.md): The server-side HTTP stack. Covers the HTTP model, route table and matching, the transport-neutral RequestLifecycle with filters and error handling, the Netty server, HTTP/2 and HTTP/3, WebSocket, JSON binding, and the 5.3.0 loopback host check.
- [HTTP client](components/http-client.md): Declarative @Client interfaces and low-level HttpClient APIs, how service IDs resolve to URLs through LoadBalancer and DiscoveryClient, and the Netty and JDK client implementations.
- [Management endpoints](components/management.md): How @Endpoint beans become HTTP routes. Covers the built-in endpoints (health, info, beans, env, loggers, routes, refresh, stop, threaddump), sensitivity and same-origin rules, and the provided health indicators.
- [Python support](components/python.md): Experimental Micronaut-for-Python ("Pyronaut"). Covers how Python sources are parsed into Micronaut AST, compiled to Java stubs and bean definitions, and executed in pooled GraalPy contexts with asyncio on Netty.
- [Dev mode](components/dev-mode.md): The experimental reloading launcher MicronautDevMain. Covers its manifest, file watching, embedded incremental compilers, in-place class redefinition vs generation restarts, retained beans, the dev endpoint, access token and LiveReload.
- [Development, build and CI](development.md): How to build and test micronaut-core. Covers the GraalVM JDK 25 toolchain, Gradle convention plugins, the no-reflection and binary-compatibility checks, test suites and TCKs, docs, and the GitHub Actions pipelines that publish to Maven Central.
- [Glossary](glossary.md): Definitions of Micronaut-specific terms used across this codebase, such as bean definition reference, $Exec, introspection, introduction advice, proxy target, ExecutionFlow, generation, Pyronaut and TCK.

## Not covered in depth

The `function`, `function-web`, `function-client`, `messaging`, `graal`, `module-info` and `reflection` modules are mentioned in [Architecture](architecture.md) but have no page of their own. `reflection/AGENTS.md` in the repository describes the `reflection` module.
