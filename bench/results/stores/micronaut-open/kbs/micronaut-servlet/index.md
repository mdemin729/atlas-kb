---
title: micronaut-servlet overview
summary: Micronaut HTTP server implementation on the Servlet API, with embedded Jetty, Tomcat, Undertow and JDK HttpServer runtimes, WAR deployment, Jakarta WebSocket and a stdin/stdout (POJA) runtime.
order: 0
sources:
  - README.md
  - settings.gradle
  - src/main/docs/guide/introduction.adoc
---

# micronaut-servlet

`micronaut-servlet` (version 6.2.3, group `io.micronaut.servlet`) lets a Micronaut application serve HTTP through the Servlet API instead of the default Netty server. It is aimed at teams that must deploy to servlet environments, prefer thread-per-request over an event loop, or want to combine existing servlets and filters with Micronaut (`src/main/docs/guide/introduction.adoc`).

A shared core (`ServletHttpHandler`) runs Micronaut routing and writes responses. Thin modules adapt it to embedded Jetty, Tomcat, Undertow, the JDK built-in `HttpServer`, a WAR-deployed servlet container, or the Apache-HttpCore-based POJA runtime that speaks HTTP over standard streams. A WebSocket module and an annotation processor extend it.

Technologies: Java, Gradle (Micronaut build plugins), Micronaut core, Jakarta Servlet and WebSocket APIs, Jetty/Tomcat/Undertow, Apache HttpComponents Core 5, GraalVM native image tests, Kotlin/Groovy/Python test suites.

```mermaid
flowchart LR
    app["Micronaut application"] --> rt["micronaut-servlet runtime module"]
    rt --> core["servlet-core handler"]
    core --> mn["micronaut-core router"]
    rt --> cont["Jetty / Tomcat / Undertow / JDK HttpServer / POJA"]
    client["HTTP client"] --> cont
```

## Pages

- [Architecture](architecture.md): Module layout, context and container views, design decisions and directory map.
- [Interfaces](interfaces.md): Published artifacts, SPIs and config prefixes provided, and libraries consumed.
- [servlet-core](components/servlet-core.md): Container-agnostic handler pipeline, response writing strategy and graceful shutdown.
- [servlet-engine and servlet-api](components/servlet-engine.md): Servlet API adaptation, `DefaultMicronautServlet`, WAR initializer, servlet annotations.
- [Server runtimes](components/server-runtimes.md): Jetty, Tomcat, Undertow and JDK server modules and their capability differences.
- [WebSocket and annotation processor](components/websocket.md): Jakarta WebSocket upgrade design and compile-time annotation mapping.
- [HTTP POJA](components/poja.md): HTTP over stdin/stdout or inherited sockets.
- [Runtime flows](flows.md): Request, startup, WebSocket upgrade, graceful shutdown and POJA sequences.
- [Development, build and CI](development.md): Gradle build, test suites, TCK modules, workflows and release.
