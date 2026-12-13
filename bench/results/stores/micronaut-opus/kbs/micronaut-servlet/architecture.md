---
title: Architecture
summary: Module structure of micronaut-servlet, how the shared ServletHttpHandler core is reused by servlet containers, the JDK HttpServer and POJA, and the design decisions behind it.
order: 10
sources:
  - settings.gradle
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.servlet.module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.servlet.implementation.gradle
  - servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpHandler.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/server/AbstractServletServer.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/DefaultServletHttpHandler.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/initializer/MicronautServletInitializer.java
---

# Architecture

## What the system is

micronaut-servlet is a set of Java libraries (Maven group `io.micronaut.servlet`, version `6.2.3` in `gradle.properties`) that let a Micronaut application serve HTTP **without the default Netty server**. Instead, Micronaut's routing, filters, body handling and error handling run on top of one of:

- an embedded **Jetty 12 (ee10)**, **Tomcat 11** or **Undertow 2.3** servlet container,
- the **JDK built-in `com.sun.net.httpserver.HttpServer`**,
- an external servlet container, by deploying the application as a **WAR**,
- a **POJA** ("Plain Old Java Application") process that reads one HTTP/1.1 connection from stdin/stdout or an inherited socket (inetd style), parsed with Apache HttpCore 5.

It is a library, not a service: it has no endpoints of its own. Applications add one runtime module and their own `@Controller` routes are served by it.

## Context view

```mermaid
flowchart LR
    client["HTTP / WebSocket client"]
    superserver["inetd / socket activation<br/>(POJA only)"]
    subgraph app["Micronaut application process"]
        routes["Application controllers, filters,<br/>@ServerWebSocket / @ServerEndpoint"]
        mnservlet["micronaut-servlet modules"]
        mncore["Micronaut core<br/>(micronaut-http-server, micronaut-router)"]
    end
    container["Servlet container<br/>Jetty / Tomcat / Undertow (embedded or WAR host)"]
    jdk["JDK com.sun.net.httpserver"]
    client -->|"HTTP/1.1, HTTP/2, WebSocket"| container
    client -->|"HTTP/1.1"| jdk
    superserver -->|"stdin/stdout or inherited channel"| mnservlet
    container -->|"Servlet API 6.1"| mnservlet
    jdk -->|"HttpExchange"| mnservlet
    mnservlet -->|"RouteExecutor, RequestLifecycle"| mncore
    mncore --> routes
```

## Module (container) view

`settings.gradle` includes these production modules. Published artifact names follow `useStandardizedProjectNames`, i.e. `micronaut-<directory>`.

| Directory | Artifact | Role |
|---|---|---|
| `servlet-core` | `micronaut-servlet-core` | Container-neutral abstraction: `ServletHttpHandler`, `ServletExchange`, request/response interfaces, file encoders, `AbstractServletServer`, `ServletServerFactory`, and the JDK `HttpServer` bootstrap (`HttpServerFactory`, `HttpServerEmbeddedServer`). See [servlet-core](components/servlet-core.md). |
| `servlet-api` | `micronaut-servlet-api` | Tiny API: `@ServletBean`, `@ServletFilterBean`, `ServletAttributes`. |
| `servlet-engine` | `micronaut-servlet-engine` | Implements the core against `jakarta.servlet`: `DefaultMicronautServlet`, `DefaultServletHttpHandler`, `DefaultServletHttpRequest/Response`, binders, `MicronautServletInitializer`, `MicronautServletConfiguration`. See [servlet-engine](components/servlet-engine.md). |
| `servlet-processor` | `micronaut-servlet-processor` | Annotation processor: maps `@WebServlet`, `@WebFilter`, `@WebListener` and Jakarta WebSocket annotations to Micronaut beans. See [WebSocket](components/websocket.md). |
| `servlet-websocket` | `micronaut-servlet-websocket` | WebSocket over the container's Jakarta WebSocket 2.1 implementation. |
| `http-server-jetty` | `micronaut-http-server-jetty` | Embedded Jetty runtime. |
| `http-server-tomcat` | `micronaut-http-server-tomcat` | Embedded Tomcat runtime. |
| `http-server-undertow` | `micronaut-http-server-undertow` | Embedded Undertow runtime. |
| `http-server-jdk` | `micronaut-http-server-jdk` | Adapts `HttpExchange` to the Servlet API so the JDK server reuses `servlet-engine`. See [embedded servers](components/embedded-servers.md). |
| `http-poja-common` | `micronaut-http-poja-common` | POJA base (`PojaHttpServerlessApplication`), request/response bases, binders. |
| `http-poja-apache` | `micronaut-http-poja-apache` | POJA implementation parsing HTTP/1.1 with Apache HttpCore 5. See [POJA](components/poja.md). |
| `http-poja-test` | `micronaut-http-poja-test` | `TestingServerlessEmbeddedApplication` for testing POJA apps over a local socket. |
| `servlet-bom` | `micronaut-servlet-bom` | Bill of materials. |

Test and sample modules (`test-suite*`, `test-sample-poja`) and the standalone `benchmarks/` project are not shipped; see [Development](development.md).

```mermaid
flowchart TD
    api["servlet-api"]
    core["servlet-core"]
    engine["servlet-engine"]
    proc["servlet-processor<br/>(annotation processor)"]
    ws["servlet-websocket"]
    jetty["http-server-jetty"]
    tomcat["http-server-tomcat"]
    undertow["http-server-undertow"]
    jdk["http-server-jdk"]
    pojac["http-poja-common"]
    pojaa["http-poja-apache"]
    pojat["http-poja-test"]
    mnhttp["io.micronaut:micronaut-http-server"]
    api --> core
    core --> mnhttp
    engine --> api
    engine -.->|"annotationProcessor"| proc
    ws --> engine
    jetty --> engine
    tomcat --> engine
    undertow --> engine
    jdk --> engine
    pojac --> core
    pojaa --> pojac
    pojat --> pojac
```

The four `http-server-*` modules apply the convention plugin `io.micronaut.build.internal.servlet.implementation`, which adds `api(projects.micronautServletEngine)` and the `micronaut-graal` annotation processor (`buildSrc/src/main/groovy/io.micronaut.build.internal.servlet.implementation.gradle`).

## Key design decisions

### One request pipeline, many transports

All transports funnel into `ServletHttpHandler<REQ, RES>` (`servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpHandler.java`). A transport only has to supply a `ServletExchange` (a `ServletHttpRequest` + `ServletHttpResponse`) via `createExchange`; the handler then runs Micronaut's `RequestLifecycle` (`ServletRequestLifecycle`), encodes the response with `ResponseLifecycle`, and writes the `ByteBody` back. This is why the JDK server and POJA get the same routing, filter, CORS, error and body semantics as the servlet containers. The handler is generic over native types: `HttpServletRequest/HttpServletResponse` in `servlet-engine`, `ApacheServletHttpRequest/ApacheServletHttpResponse` in POJA.

### The JDK server reuses the Servlet engine through an adapter

Rather than implementing a second exchange type, `http-server-jdk` wraps `HttpExchange` in `HttpExchangeHttpServletRequest`/`HttpExchangeHttpServletResponse` (Servlet API facades) and calls `DefaultServletHttpHandler` from `ServletApiHttpHandler`. The bootstrap of the JDK server itself (`HttpServerFactory`, `HttpServerEmbeddedServer`, `JdkServerShutdownGate`) lives in `servlet-core` and works with any `com.sun.net.httpserver.HttpHandler` bean.

### Async when the container allows it, blocking otherwise

`ServletHttpHandler.service` checks `isAsyncSupported()`. On the async path it calls `executeAsync` (backed by `AsyncContext` in `DefaultServletHttpRequest`), releasing the container thread while the route runs, and completes exactly once (`completeOnce`) even if the container times out the request. On the blocking path it waits on the `CompletableFuture`. Completed bodies are written inline when on the container thread or ≤16 KiB (`INLINE_WRITE_LIMIT`); streaming bodies use a `WriteListener`. Defaults: `micronaut.servlet.async-supported=true`, `enable-virtual-threads=true`.

### Embedded containers are assembled from Micronaut beans

Each embedded runtime has a `@Factory` extending `io.micronaut.servlet.http.server.ServletServerFactory` (SSL context building, host/port resolution, static resource configs) that produces the native server bean (`Server`, `Tomcat`, `Undertow.Builder`). The `EmbeddedServer` bean (`JettyServer`, `TomcatServer`, `UndertowServer`) extends `AbstractServletServer`. The container is populated by `ServletContainerInitializer` beans, chiefly `MicronautServletInitializer`, which registers every `Servlet`, `Filter` and `@WebListener` bean, including `DefaultMicronautServlet` mapped to `micronaut.servlet.mapping` (default `/*`). The same initializer is listed in `META-INF/services/jakarta.servlet.ServletContainerInitializer`, so WAR deployment uses identical wiring.

### Runtime selection by classpath and `enabled` flags

Each runtime package is guarded by a package-level `@Requires` with an `enabled` property defaulting to `true` (`micronaut.server.jetty.enabled`, `micronaut.server.tomcat.enabled`, `micronaut.server.undertow.enabled`, `micronaut.server.jdk.enabled`, `poja.apache.enabled`). Each runtime's configuration class `@Replaces(HttpServerConfiguration.class)`, so only one runtime is expected on the classpath at a time, or the others are disabled by property.

### Graceful shutdown and container-native features

`AbstractServletServer` implements `GracefulShutdownCapable`: `stopAcceptingRequests()` (Jetty shuts its connectors down, Tomcat pauses its connectors, Undertow uses `GracefulShutdownHandler`, the JDK server closes `JdkServerShutdownGate` to answer 503) and then waits for `ServletHttpHandler.awaitIdle()`. Compression (`micronaut.servlet.compression`) is delegated to each container's own encoder rather than reimplemented, as the comments in `ServletCompressionConfiguration` and `JettyFactory.compressIfEnabled` explain.

### WebSocket without container endpoint registration

`JakartaWebSocketUpgrader` never registers endpoints with the container; it builds a `ServerEndpointConfig` per connection and calls `ServerContainer.upgradeHttpToWebSocket` (Jakarta WebSocket 2.1) after the Micronaut filter chain ran on the handshake, so security filters cannot be bypassed. See [WebSocket](components/websocket.md).

### Deprecated duplicates kept for binary compatibility

`servlet-engine` still contains `io.micronaut.servlet.engine.server.AbstractServletServer` and `ServletServerFactory`, deprecated `forRemoval` since 5.2.0 in favour of the `io.micronaut.servlet.http.server` versions in `servlet-core`. New code and all in-repo runtimes use the `servlet-core` ones.

## Constraints

- Java 25 source/target for all modules (`io.micronaut.build.internal.servlet.module.gradle`); CI builds with GraalVM JDK 25.
- Micronaut core `5.2.22`, Servlet API `6.1.0`, Jakarta WebSocket `2.2.0`, Jetty `12.1.14`, Tomcat `11.0.27`, Undertow `2.3.27.Final`, HttpCore5 `5.4.4` (`gradle/libs.versions.toml`).
- Native image: modules use `micronaut-graal` and ship `META-INF/native-image` resource config (`servlet-engine/src/main/resources/META-INF/native-image/...`).

## Directory layout

| Path | Contents |
|---|---|
| `servlet-*/`, `http-server-*/`, `http-poja-*/` | Production modules (see table above) |
| `test-suite-http-server-tck-*/` | Runs Micronaut's HTTP server TCK against each runtime |
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-kotlin-jetty`, `test-suite-python` | Doc-snippet and integration tests in several languages |
| `test-suite-jetty-*-access-log/` | Jetty access log variants |
| `test-sample-poja/` | Runnable POJA sample application |
| `benchmarks/` | Standalone wrk-based load test project |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.servlet.*` |
| `src/main/docs/guide/` | Asciidoc user guide |
