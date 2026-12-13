---
title: Micronaut Core
summary: Core of the Micronaut Framework, a JVM framework whose compile-time dependency injection, AOP, Netty HTTP server and client and management endpoints are published as io.micronaut artifacts.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---

# Micronaut Core

`micronaut-core` is the Gradle monorepo (root project `micronaut-parent`, group `io.micronaut`, version 5.3.0) that holds the core of the Micronaut Framework: dependency injection, aspect-oriented programming, configuration, HTTP routing, a Netty-based HTTP server and client, WebSocket, management endpoints, discovery SPIs and serverless function support. It builds libraries, not a service.

Its defining idea is that the framework infrastructure is computed at compile time by annotation processors (Java), KSP (Kotlin) and AST transforms (Groovy), giving fast startup, low memory, minimal reflection and no runtime bytecode generation. Reflection use is policed per class by a `noReflection` build check.

Main technologies: Java 25 (GraalVM), Gradle with Micronaut convention plugins, Netty, Reactor, Jackson 3, Jakarta Inject, JUnit 5 and Spock, plus an experimental GraalPy integration.

```mermaid
flowchart LR
    devs["Application developers"] --> proc["Compile-time processors"]
    proc --> rt["Runtime modules (inject, context, http, management)"]
    rt --> netty["Netty / Reactor / Jackson"]
    others["Other Micronaut repos"] --> rt
    rt --> maven["Maven Central artifacts"]
```

## Pages

- [Architecture](architecture.md) - Module map, dependency direction, design decisions and directory layout.
- [Interfaces](interfaces.md) - Published artifacts, management endpoints and consumed third-party libraries.
- [Compile-time processing](components/compile-time-processing.md) - core-processor and inject-java processors: rounds, creator selection, generated $Definition classes and META-INF/micronaut entries.
- [Python compiler](components/python-compiler.md) - inject-python: Pyronaut compilation of Python sources inside javac, stubs, GraalPy VFS and options.
- [Inject, AOP and context runtime](components/inject-and-context.md) - core services, DefaultBeanContext lifecycle, environment, conditions, interceptor chains, Micronaut.run, scopes, scheduling and retry.
- [HTTP core](components/http-core.md) - the http module: request/response model, ByteBody, message body handlers, filters and phases, @SameOrigin.
- [HTTP server](components/http-server.md) - http-server: RequestLifecycle, RouteExecutor, error handling, CORS and origin checks, loopback host check.
- [HTTP stack](components/http-stack.md) - Router matching and builders, Netty server pipeline and request path, Netty client pools.
- [HTTP client core](components/http-client-core.md) - client API, @Client advice, configuration defaults, load balancing and outlier detection.
- [HTTP server TCK](components/http-server-tck.md) - shared server tests, runner modules and the seeded fuzz suite.
- [Management, discovery and functions](components/management.md) - Endpoints and sensitivity, health aggregation, discovery SPIs, heartbeat, functions.
- [Python integration](components/python-integration.md) - Experimental GraalPy runtime in context-python: context factory, pool, asyncio, interop.
- [Development mode](components/dev-mode.md) - dev launcher: manifest, generations, compilers, in-place reload, request gating.
- [Development](development.md) - Build, test, CI and release.
- [Glossary](glossary.md) - Project-specific terms.
