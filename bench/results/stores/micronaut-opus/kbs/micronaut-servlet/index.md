---
title: Micronaut Servlet
summary: Java libraries that run Micronaut HTTP applications on Jetty, Tomcat, Undertow, the JDK HttpServer, external servlet containers (WAR) or inetd-style POJA processes instead of Netty.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
---

# Micronaut Servlet

micronaut-servlet (`micronaut-projects/micronaut-servlet`, version `6.2.3`, Maven group `io.micronaut.servlet`) integrates the Micronaut framework with servlet containers and other non-Netty HTTP transports. An application adds one runtime module and its normal Micronaut controllers, filters, CORS, error handling, file responses and WebSockets are served by that runtime instead of Micronaut's default Netty server.

The runtimes are embedded **Jetty 12**, **Tomcat 11** and **Undertow 2.3**, the **JDK built-in `com.sun.net.httpserver.HttpServer`**, deployment as a **WAR** into any Servlet 6 container, and **POJA** — a plain Java process that answers HTTP/1.1 on stdin/stdout or an inherited socket (inetd style), parsed with Apache HttpCore 5. All of them feed one shared, transport-neutral request pipeline (`ServletHttpHandler` in `servlet-core`), which is why they behave alike; a WebSocket module adds Micronaut and Jakarta WebSocket endpoints on the three servlet containers.

The repository is a Gradle multi-project build of libraries (no deployable service and no endpoints of its own), plus TCK and multi-language test suites, a POJA sample and a standalone benchmark harness.

**Main technologies:** Java 25, Micronaut 5.2 (core, router, reactor, websocket), Jakarta Servlet 6.1, Jakarta WebSocket 2.2 API, Jetty 12.1, Tomcat 11.0, Undertow 2.3, Apache HttpCore 5.4, Gradle with Micronaut build plugins, GraalVM native image, Spock/JUnit.

## Context

```mermaid
flowchart LR
    client["HTTP / WebSocket clients"]
    inetd["inetd / socket activation"]
    subgraph lib["micronaut-servlet"]
        runtimes["Runtimes<br/>Jetty, Tomcat, Undertow, JDK, POJA"]
        engine["servlet-engine<br/>(Jakarta Servlet)"]
        core["servlet-core<br/>ServletHttpHandler"]
        ws["servlet-websocket"]
    end
    war["External servlet container (WAR)"]
    mn["Micronaut core<br/>routing, filters, lifecycles"]
    app["Application controllers"]
    client --> runtimes
    client --> war
    inetd --> runtimes
    war --> engine
    runtimes --> engine
    runtimes --> core
    ws --> engine
    engine --> core
    core --> mn
    mn --> app
```

## Pages

- [Architecture](architecture.md) — Module structure of micronaut-servlet, how the shared ServletHttpHandler core is reused by servlet containers, the JDK HttpServer and POJA, and the design decisions behind it.
- [Interfaces](interfaces.md) — Maven artifacts, public APIs, SPIs, configuration namespaces and service-loader entries micronaut-servlet provides, and the libraries and containers it consumes at run time.
- [servlet-core](components/servlet-core.md) — The transport-neutral request pipeline (ServletHttpHandler, ServletExchange), server base classes, file encoders and the JDK HttpServer bootstrap that every runtime builds on.
- [servlet-engine](components/servlet-engine.md) — Jakarta Servlet implementation of the core pipeline: DefaultMicronautServlet, DefaultServletHttpHandler, MicronautServletInitializer, servlet bean registration and WAR deployment.
- [Embedded server runtimes](components/embedded-servers.md) — How the Jetty, Tomcat, Undertow and JDK HttpServer runtime modules build their native server from Micronaut beans, and their configuration prefixes, TLS, threading, access logs and shutdown.
- [POJA runtime](components/poja.md) — Serving Micronaut HTTP from a plain Java process over stdin/stdout or an inherited socket, parsed with Apache HttpCore 5; connection loop, limits, configuration and test support.
- [WebSocket and annotation processing](components/websocket.md) — servlet-websocket (Micronaut and Jakarta WebSocket endpoints via upgradeHttpToWebSocket) and servlet-processor (compile-time mapping of @WebServlet, @WebFilter, @ServerEndpoint).
- [Runtime flows](flows.md) — Sequence diagrams for embedded server startup, an HTTP request through a servlet container, the JDK HttpServer path, WebSocket handshake, POJA connection handling and graceful shutdown.
- [Development, testing and release](development.md) — How to build and test with Gradle and JDK 25, the TCK and test-suite modules, the benchmarks project, and the GitHub Actions CI, snapshot and release pipelines.
- [Glossary](glossary.md) — Definitions of project-specific terms such as POJA, runtime, exchange, ServletHttpHandler, TCK, native static resources and graceful shutdown gate.
