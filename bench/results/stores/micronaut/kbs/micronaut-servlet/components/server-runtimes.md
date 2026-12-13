---
title: Server runtimes (Jetty, Tomcat, Undertow, JDK)
summary: The four embedded HTTP server modules, how each wraps its container into a Micronaut EmbeddedServer, their config prefixes, enabling and disabling, and per-runtime capability differences.
order: 40
sources:
  - http-server-jetty/src/main/java/io/micronaut/servlet/jetty/JettyServer.java
  - http-server-jetty/src/main/java/io/micronaut/servlet/jetty/JettyConfiguration.java
  - http-server-tomcat/src/main/java/io/micronaut/servlet/tomcat/TomcatServer.java
  - http-server-undertow/src/main/java/io/micronaut/servlet/undertow/UndertowConfiguration.java
  - http-server-jdk/src/main/java/io/micronaut/servlet/http/server/jdk/ServletApiHttpHandler.java
  - src/main/docs/guide/parity.adoc
---

# Server runtimes

Each runtime module is a leaf: a `@Factory` that builds and configures the container, a `*Server extends AbstractServletServer<T>` (an `EmbeddedServer`), and a `*Configuration`. Users add exactly one module to the classpath.

| Module (artifact) | Container dependency | Config prefix | Notes |
|---|---|---|---|
| `http-server-jetty` (`micronaut-http-server-jetty`) | `jetty.servlet`, `jetty.http2.server`, ALPN server (`http-server-jetty/build.gradle.kts`) | `micronaut.server.jetty` | `@Replaces(HttpServerConfiguration)` on `JettyConfiguration`; extra connectors via `@EachProperty`; SSL reload (`JettySslContextReload`); optional access log via `logback-access-jetty12` (`compileOnly`) |
| `http-server-tomcat` (`micronaut-http-server-tomcat`) | `tomcat-embed-core` | `micronaut.server.tomcat` | `TomcatVirtualThreadEnabler`; graceful shutdown pauses connectors |
| `http-server-undertow` (`micronaut-http-server-undertow`) | `undertow-servlet` | `micronaut.server.undertow` | Graceful shutdown answers 503 |
| `http-server-jdk` (`micronaut-http-server-jdk`) | JDK `com.sun.net.httpserver` (no external dependency) | `micronaut.server.jdk` | `@Experimental` handler; `binaryCompatibility` checks disabled; access log via `micronaut.server.jdk.access-logger` |

Prefix values are `HttpServerConfiguration.PREFIX + ".<name>"` (e.g. `JettyConfiguration.PREFIX`, `UndertowConfiguration.PREFIX`). Enable/disable flags follow `micronaut.server.<runtime>.enabled` (default true), applied in each module's `package-info.java`; the JDK docs state `micronaut.server.jdk.enabled: false` (`src/main/docs/guide/httpServer.adoc`).

## JDK HttpServer specifics

`ServletApiHttpHandler` (`@Requires(missingBeans = HttpHandler.class)`) is a `com.sun.net.httpserver.HttpHandler` that wraps the exchange in `HttpExchangeHttpServletRequest`/`Response` and calls the servlet handler. It:

- rejects invalid `Host` headers with 400 (the JDK server accepts anything);
- sends `-1` length for no-body and `0` (chunked) for unknown length;
- leaves the exchange unterminated if the body fails after headers are sent, so the connection is dropped rather than looking like a complete response;
- has a single listener, so with TLS enabled it serves HTTPS only; any `com.sun.net.httpserver.Filter` bean is applied to every context (this is how the access log is installed).

## Capability differences

`src/main/docs/guide/parity.adoc` is the authoritative matrix. Summary: Jetty/Tomcat/Undertow support streamed request bodies, multipart (container-parsed), compression (`micronaut.servlet.compression.*`), HTTP/2 (`micronaut.server.http-version: 2.0`), TLS, virtual threads and graceful shutdown. The JDK server lacks multipart, compression and HTTP/2 and only waits (does not stop accepting) on graceful shutdown. [POJA](poja.md) lacks most of these.

Shared pieces (handler, graceful shutdown, server base class) are in [servlet-core](servlet-core.md); WebSocket per container (`jetty`, `tomcat`, `undertow` sub-packages) is in [websocket](websocket.md).
