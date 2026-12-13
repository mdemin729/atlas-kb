---
title: Architecture
summary: Module layout of micronaut-servlet, how the shared ServletHttpHandler core is reused by Jetty, Tomcat, Undertow, JDK HttpServer and POJA runtimes, and the design decisions behind it.
order: 10
sources:
  - settings.gradle
  - servlet-core/build.gradle.kts
  - servlet-engine/build.gradle.kts
  - servlet-api/build.gradle.kts
  - servlet-websocket/build.gradle
  - http-poja-apache/build.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.servlet.implementation.gradle
  - src/main/docs/guide/introduction.adoc
  - src/main/docs/guide/parity.adoc
---

# Architecture

`micronaut-servlet` (Gradle root `servlet-parent`, published under group `io.micronaut.servlet`) implements the Micronaut HTTP server contract on top of the Servlet API and other blocking I/O transports, as an alternative to the default Netty server (`src/main/docs/guide/introduction.adoc`). Applications pick a runtime by putting one module on the classpath.

## Context view

```mermaid
flowchart LR
    client["HTTP client / browser"]
    subgraph app["User Micronaut application"]
        controllers["Controllers, filters, WebSocket endpoints"]
        servletlib["micronaut-servlet modules"]
    end
    core["micronaut-core (http-server, router, runtime)"]
    containers["Embedded containers: Jetty, Tomcat, Undertow, JDK HttpServer"]
    war["External servlet container (WAR deployment)"]
    stdio["Process stdin/stdout or inherited socket (systemd, launchd)"]
    client -->|"HTTP"| containers
    client -->|"HTTP"| war
    client -->|"HTTP over pipe"| stdio
    containers --> servletlib
    war --> servletlib
    stdio --> servletlib
    servletlib -->|"RouteExecutor, Router, MessageBodyHandlerRegistry"| core
    core --> controllers
```

The library consumes `micronaut-core` abstractions (router, `RouteExecutor`, body handlers, `EmbeddedServer`) and a container library; it provides an `EmbeddedServer` implementation per container. See [Interfaces](interfaces.md).

## Module (container) view

```mermaid
flowchart TD
    api["servlet-api: ServletAttributes, @ServletBean, @ServletFilterBean"]
    core["servlet-core: ServletHttpHandler, request/response abstractions, AbstractServletServer"]
    engine["servlet-engine: DefaultMicronautServlet, Servlet-API request/response, binders, compression config"]
    ws["servlet-websocket: Jakarta WebSocket bridge"]
    proc["servlet-processor: annotation processor"]
    jetty["http-server-jetty"]
    tomcat["http-server-tomcat"]
    undertow["http-server-undertow"]
    jdk["http-server-jdk"]
    pojac["http-poja-common"]
    pojaa["http-poja-apache"]
    api --> core
    engine --> api
    ws --> engine
    jetty --> engine
    tomcat --> engine
    undertow --> engine
    jdk --> engine
    pojac --> core
    pojaa --> pojac
    engine -.->|"annotation processor"| proc
```

| Module | Role | Detail |
|---|---|---|
| `servlet-core` | Container-agnostic request pipeline | [servlet-core](components/servlet-core.md) |
| `servlet-api` | Small public API (attributes, annotations); re-exports `servlet-core` and the Jakarta Servlet API | `servlet-api/build.gradle.kts` |
| `servlet-engine` | Adapts `jakarta.servlet` objects to the core abstractions | [servlet-engine](components/servlet-engine.md) |
| `http-server-jetty/tomcat/undertow/jdk` | One `EmbeddedServer` per runtime | [server runtimes](components/server-runtimes.md) |
| `servlet-websocket` | Micronaut WebSocket model over Jakarta WebSocket | [websocket](components/websocket.md) |
| `servlet-processor` | Maps `@WebServlet`/`@WebFilter`/`@WebListener` and Jakarta WebSocket annotations to Micronaut annotations | [websocket](components/websocket.md) |
| `http-poja-common`, `http-poja-apache`, `http-poja-test` | HTTP over stdin/stdout ("POJA") | [poja](components/poja.md) |
| `servlet-bom` | Bill of materials | `servlet-bom/build.gradle` |
| `test-suite*`, `test-sample-poja`, `benchmarks` | Tests, TCK runners, samples, load benchmarks | [Development](development.md) |

## Key design decisions

- **One handler, many transports.** `ServletHttpHandler<REQ, RES>` (`servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpHandler.java`) is abstract over the native request/response types and obtains `Router`, `RouteExecutor` and `MessageBodyHandlerRegistry` from the `ApplicationContext`. Servlet containers, the JDK server and POJA each supply a subclass or wrapper, so routing, body handling, file responses, graceful-shutdown accounting (`activeRequests`) and WebSocket upgrade are written once.
- **Servlet API is the lingua franca.** Jetty, Tomcat, Undertow and the JDK server all end up as `HttpServletRequest`/`HttpServletResponse`. The JDK server adapts `com.sun.net.httpserver.HttpExchange` into servlet-shaped objects (`http-server-jdk/.../HttpExchangeHttpServletRequest.java`) so `servlet-engine` is reused.
- **Runtime chosen by classpath.** Each runtime's `package-info.java` is annotated with `@Requires(property = ...enabled, value = "true", defaultValue = "true")`, so adding the module enables it and `...enabled: false` turns it off.
- **Container libraries are `implementation`, WebSocket impls are `compileOnly`.** `servlet-websocket` deliberately does not export the Jakarta WebSocket API, because the container supplies it (Tomcat bundles a newer one) and a duplicate can cause `NoSuchMethodError` (`servlet-websocket/build.gradle`).
- **Optional integrations are guarded by `@Requires(classes=...)`** (Netty streamed-response recognition in core, reflection support in WebSocket, logback access log in Jetty) so the dependencies stay `compileOnly`.
- **Blocking model, with opt-in virtual threads.** `ServletConfiguration` defaults `isAsyncSupported()` and `isEnableVirtualThreads()` to `true`; POJA is strictly serial. Behaviour differences per runtime are tracked in `src/main/docs/guide/parity.adoc`.
- **Conformance via the shared HTTP TCK.** `test-suite-http-server-tck-*` modules run `micronaut-http-server-tck` against each runtime.

## Directory layout

| Path | Contents |
|---|---|
| `servlet-*/`, `http-server-*/`, `http-poja-*/` | Production modules (`src/main/java`) |
| `test-suite*/`, `test-sample-poja/` | Test projects (Java, Groovy, Kotlin, Python, access-log variants) |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.servlet.{base,module,implementation,http-server-tck-module}` |
| `src/main/docs/guide/` | Asciidoc user guide |
| `benchmarks/` | Standalone Gradle build (`benchmarks/build.gradle`), run scripts, a `post.lua` load script and result files |
| `.github/workflows/` | CI, native tests, release, snapshot publishing |
| `.agents/`, `.clinerules/` | Agent skill/rule files for contributors (not part of the product) |
