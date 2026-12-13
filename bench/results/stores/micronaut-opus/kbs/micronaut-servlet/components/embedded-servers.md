---
title: Embedded server runtimes
summary: How the Jetty, Tomcat, Undertow and JDK HttpServer runtime modules build their native server from Micronaut beans, and their configuration prefixes, TLS, threading, access logs and shutdown.
order: 50
sources:
  - http-server-jetty/build.gradle.kts
  - http-server-jetty/src/main/java/io/micronaut/servlet/jetty/JettyFactory.java
  - http-server-jetty/src/main/java/io/micronaut/servlet/jetty/JettyServer.java
  - http-server-jetty/src/main/java/io/micronaut/servlet/jetty/JettyConfiguration.java
  - http-server-tomcat/src/main/java/io/micronaut/servlet/tomcat/TomcatFactory.java
  - http-server-tomcat/src/main/java/io/micronaut/servlet/tomcat/TomcatServer.java
  - http-server-tomcat/src/main/java/io/micronaut/servlet/tomcat/TomcatConfiguration.java
  - http-server-tomcat/src/main/java/io/micronaut/servlet/tomcat/TomcatVirtualThreadEnabler.java
  - http-server-undertow/src/main/java/io/micronaut/servlet/undertow/UndertowFactory.java
  - http-server-undertow/src/main/java/io/micronaut/servlet/undertow/UndertowConfiguration.java
  - http-server-jdk/src/main/java/io/micronaut/servlet/http/server/jdk/ServletApiHttpHandler.java
  - http-server-jdk/src/main/java/io/micronaut/servlet/http/server/jdk/JdkHttpServerConfiguration.java
---

# Embedded server runtimes

Each runtime module is an application dependency that turns a Micronaut app into a self-hosted server. All four depend on `micronaut-servlet-engine` (via the `io.micronaut.build.internal.servlet.implementation` convention plugin) and follow the same pattern:

```mermaid
flowchart TD
    cfg["XxxConfiguration<br/>@Replaces HttpServerConfiguration"]
    factory["XxxFactory<br/>extends ServletServerFactory"]
    native["Native server bean<br/>Server / Tomcat / Undertow.Builder"]
    sci["ServletContainerInitializer beans<br/>(MicronautServletInitializer)"]
    servlet["DefaultMicronautServlet + Servlet/Filter beans"]
    es["XxxServer<br/>extends AbstractServletServer"]
    handler["DefaultServletHttpHandler"]
    cfg --> factory
    factory -->|"@Singleton @Primary"| native
    sci -->|"added to the context"| native
    sci -->|"registers"| servlet
    native --> es
    servlet --> handler
```

## Runtime comparison

| | Jetty | Tomcat | Undertow | JDK HttpServer |
|---|---|---|---|---|
| Artifact | `micronaut-http-server-jetty` | `micronaut-http-server-tomcat` | `micronaut-http-server-undertow` | `micronaut-http-server-jdk` |
| Native library | `org.eclipse.jetty.ee10:jetty-ee10-servlet` 12.1.x, `jetty-http2-server`, `jetty-alpn-server`, `jetty-alpn-java-server` | `org.apache.tomcat.embed:tomcat-embed-core` 11.0.x | `io.undertow:undertow-servlet` 2.3.x | JDK `com.sun.net.httpserver` |
| Config class / prefix | `JettyConfiguration` / `micronaut.server.jetty` | `TomcatConfiguration` / `micronaut.server.tomcat` | `UndertowConfiguration` / `micronaut.server.undertow` | `JdkHttpServerConfiguration` / `micronaut.server.jdk` |
| Disable flag | `micronaut.server.jetty.enabled=false` | `micronaut.server.tomcat.enabled=false` | `micronaut.server.undertow.enabled=false` | `micronaut.server.jdk.enabled=false` |
| Factory | `JettyFactory` | `TomcatFactory` | `UndertowFactory` | `HttpServerFactory` (in servlet-core) |
| `EmbeddedServer` | `JettyServer` | `TomcatServer` | `UndertowServer` | `HttpServerEmbeddedServer` (in servlet-core) |
| Native builder config | `HttpConfiguration` via `@ConfigurationBuilder` | `Connector` via `@ConfigurationBuilder`, `protocol` (default `org.apache.coyote.http11.Http11NioProtocol`) | `Undertow.Builder`, plus `worker-options`, `socket-options`, `server-options` maps | none |
| HTTP/2 | h2c and ALPN when `micronaut.server.http-version=2.0` | honours `micronaut.server.http-version` (per comment in `UndertowFactory`) | `UndertowOptions.ENABLE_HTTP2` when `http-version=2.0` | no |
| Graceful stop of accepting | `AbstractConnector.shutdown()` on each connector | `Connector.pause()` | `GracefulShutdownHandler.shutdown()` | `JdkServerShutdownGate` answers `503` |
| Access log | `micronaut.server.jetty.access-log.*` (Jetty `CustomRequestLog`, or logback-access `RequestLogImpl` when on the classpath) | `micronaut.server.tomcat.access-log.*` (access log valve) | `micronaut.server.undertow.access-log.*` (`AccessLogHandler`) | `micronaut.server.jdk.access-logger.*` (`AccessLogFilter`, SLF4J logger `HTTP_ACCESS_LOGGER`) |

All container configuration classes call `setDateHeader(false)` because the container adds its own `Date` header.

## Jetty

`JettyFactory.jettyServer(...)` (`http-server-jetty/src/main/java/io/micronaut/servlet/jetty/JettyFactory.java:168`):

- Creates a `Server` over a `QueuedThreadPool` sized by `micronaut.servlet.max-threads`/`min-threads`; with virtual threads enabled the pool's virtual-thread executor is the `blocking` `ExecutorService` bean.
- Creates a `ServletContextHandler` on the context path and adds every `ServletContainerInitializer` bean.
- Static resources go through the Micronaut servlet by default; `micronaut.server.jetty.native-static-resources=true` installs Jetty `ResourceHandler`s instead, which bypass Micronaut filters (CORS gets a Jetty handler of its own).
- Wraps handlers in Jetty's `GzipHandler` when `micronaut.servlet.compression.enabled`.
- With SSL, adds an HTTPS connector first (random port in `test` if left at the default) and the HTTP connector only when `micronaut.server.dual-protocol` is set. Client authentication defaults to `NEED` in `updateSslContextFactory` when none is configured.
- `JettySslContextReload` and `JettySSLSessionProvider` handle certificate reload and exposing the `SSLSession`.

`JettyServer` adds extra connectors from `micronaut.server.jetty.connectors.*` (`ConnectorConfiguration`, an `@EachProperty`) and for every port in `Router.getExposedPorts()`. `micronaut.server.jetty.init-parameters` sets servlet init params.

## Tomcat

`TomcatFactory.tomcatServer(...)` builds `Tomcat` from an HTTP `Connector` and an optional `@Named("https")` connector (created when `micronaut.ssl.enabled=true`). It forces `asyncFileServingEnabled=false`, applies compression to the connectors, adds the access log valve, and registers `MicronautServletInitializer` with the static resource mappings appended to the Micronaut servlet. Thread limits: `TomcatVirtualThreadEnabler` (Java 21+) replaces each connector's executor with a `VirtualThreadExecutor("tomcat-handler-")` when virtual threads are enabled; `max-threads` is then ignored with a warning, otherwise a `StandardThreadExecutor` named `tomcatThreadPool` is used.

## Undertow

`UndertowFactory.undertowBuilder(...)` deploys a servlet `DeploymentInfo` into `Servlets.defaultContainer()`, mounts it on the context path, then wraps it: compression → `GracefulShutdownHandler` → `AccessLogHandler`. It adds HTTPS/HTTP listeners like the others and extra listeners for exposed ports. `UndertowServer` waits for both the handler's request count and Undertow's own exchanges during graceful shutdown, so written but unflushed responses are not dropped.

## JDK HttpServer

`http-server-jdk` is an adapter: `ServletApiHttpHandler` (a `com.sun.net.httpserver.HttpHandler` bean, `@Requires(missingBeans = HttpHandler.class)`) wraps each `HttpExchange` in `HttpExchangeHttpServletRequest`/`HttpExchangeHttpServletResponse` and calls `DefaultServletHttpHandler.service`. Notable behaviour (`http-server-jdk/src/main/java/io/micronaut/servlet/http/server/jdk/ServletApiHttpHandler.java`):

- Requests with an invalid `Host` header are rejected with `400` before reaching Micronaut, because the JDK server accepts any value.
- Response length passed to `sendResponseHeaders` is `-1` for no body, `0` (chunked) for unknown length, or the declared length (issue #1117).
- If the body fails after headers were sent the exchange is deliberately left unterminated so the JDK server drops the connection rather than presenting a truncated body as complete.

The server, executor and HTTPS setup are in [servlet-core](servlet-core.md#jdk-httpserver-bootstrap). The module is marked `@Experimental` and has binary compatibility checks disabled (`http-server-jdk/build.gradle.kts`).
