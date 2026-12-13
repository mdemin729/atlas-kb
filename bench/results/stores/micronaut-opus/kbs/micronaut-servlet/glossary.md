---
title: Glossary
summary: Definitions of project-specific terms such as POJA, runtime, exchange, ServletHttpHandler, TCK, native static resources and graceful shutdown gate.
order: 100
sources:
  - servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpHandler.java
  - http-poja-common/src/main/java/io/micronaut/http/poja/PojaHttpServerlessApplication.java
  - http-server-jetty/src/main/java/io/micronaut/servlet/jetty/JettyConfiguration.java
  - src/main/docs/guide/toc.yml
---

# Glossary

| Term | Meaning |
|---|---|
| **Runtime** | One of the modules that hosts the Micronaut request pipeline: Jetty, Tomcat, Undertow, JDK HttpServer, POJA. Exactly one is expected to be active; the others are disabled with their `enabled` property. See [Embedded servers](components/embedded-servers.md). |
| **Netty server** | Micronaut's default HTTP server (`micronaut-http-server-netty`), which this project replaces. The guide's "parity" section and many code comments compare behaviour against it. |
| **POJA** | "Plain Old Java Application": a process that serves HTTP over stdin/stdout or an inherited socket instead of listening on a port, suited to inetd-style super servers. See [POJA](components/poja.md). |
| **Inherited channel** | `System.inheritedChannel()`, the socket a super server passes to the process; POJA prefers it to stdin/stdout (`poja.apache.use-inherited-channel`). |
| **`ServletHttpHandler`** | The transport-neutral handler in `servlet-core` that runs Micronaut's request and response lifecycles for any native request/response pair. |
| **Exchange (`ServletExchange`)** | The pair of a `ServletHttpRequest` and `ServletHttpResponse` wrapping a native request/response. Closing it releases the body and multipart temp files. |
| **Servlet engine** | `servlet-engine`: the implementation of the core pipeline against `jakarta.servlet`, shared by the container runtimes, the JDK runtime and WAR deployments. |
| **`DefaultMicronautServlet`** | The single servlet (named `micronaut`) through which Micronaut routes are served inside a container. |
| **`MicronautServletInitializer`** | `ServletContainerInitializer` that registers Micronaut's servlet and every `Servlet`/`Filter`/`@WebListener` bean in the container. |
| **WAR deployment** | Deploying the application into an external Servlet 6 container; bootstrapped through the service-loader entry for `MicronautServletInitializer`. |
| **Async path / blocking path** | Whether a request is handled through the servlet `AsyncContext` (container thread released) or by waiting on the container thread; chosen per request by `isAsyncSupported()`. |
| **Inline write** | Writing a complete response body with a blocking write on the current thread; allowed on the container thread or for bodies ≤16 KiB. |
| **Graceful shutdown** | `micronaut.lifecycle.graceful-shutdown.enabled`: stop accepting, then wait until `ServletHttpHandler.getActiveRequests()` reaches zero. |
| **Shutdown gate** | `JdkServerShutdownGate`, the first JDK `HttpServer` filter that answers `503` once graceful shutdown starts, since the JDK server cannot pause accepting. |
| **Native static resources** | `micronaut.server.jetty.native-static-resources`: serve static files with Jetty's `ResourceHandler` instead of Micronaut's resolver (bypasses Micronaut filters). |
| **Upgrader** | `ServletWebSocketUpgrader` / `JakartaWebSocketUpgrader`, which switches a filtered handshake to the container's Jakarta WebSocket implementation. |
| **Jakarta endpoint** | A class annotated with `jakarta.websocket` `@ServerEndpoint`/`@ClientEndpoint`, mapped to Micronaut WebSocket beans by `servlet-processor`. |
| **TCK** | Micronaut's HTTP Server Technology Compatibility Kit (`micronaut-http-server-tck`), run against every runtime by the `test-suite-http-server-tck-*` modules. |
| **BOM** | `micronaut-servlet-bom`, the Maven bill of materials aligning versions of all modules. |
