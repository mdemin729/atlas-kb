---
title: Interfaces
summary: Maven artifacts, embedded servers, annotations and config prefixes micronaut-servlet provides, and the micronaut-core, container and Apache libraries it consumes.
order: 20
provides:
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-core"
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-api"
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-engine"
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-websocket"
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-processor"
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-server-jetty"
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-server-tomcat"
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-server-undertow"
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-server-jdk"
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-poja-common"
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-poja-apache"
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-poja-test"
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-bom"
consumes:
  - kind: package
    name: "io.micronaut:micronaut-http-server"
  - kind: package
    name: "io.micronaut:micronaut-router"
  - kind: package
    name: "io.micronaut:micronaut-websocket"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut:micronaut-jackson-core"
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
  - kind: package
    name: "jakarta.servlet:jakarta.servlet-api"
  - kind: package
    name: "org.apache.httpcomponents.core5:httpcore5"
  - kind: package
    name: "org.apache.tomcat.embed:tomcat-embed-core"
  - kind: package
    name: "io.undertow:undertow-servlet"
---

# Interfaces

The repository is a library set; it exposes no network endpoints of its own. What crosses its boundary is Maven artifacts, Micronaut beans/SPIs, configuration properties and, at run time, the HTTP server it starts for the host application. Coordinates use group `io.micronaut.servlet` (`gradle.properties`) and standardized artifact names (`useStandardizedProjectNames` in `settings.gradle`; names appear in `src/main/docs/guide/*.adoc`). Jetty coordinates (`org.eclipse.jetty.ee10:jetty-ee10-servlet` etc.) and exact Maven coordinates of dependencies are resolved from `gradle/libs.versions.toml` and were not individually verified; they are shown as the libraries named in the build files.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.servlet:micronaut-servlet-core` | Container-agnostic `ServletHttpHandler`, exchange abstractions | `servlet-core/build.gradle.kts` |
| package | `io.micronaut.servlet:micronaut-servlet-api` | `ServletAttributes`, `@ServletBean`, `@ServletFilterBean` | `servlet-api/build.gradle.kts` |
| package | `io.micronaut.servlet:micronaut-servlet-engine` | `DefaultMicronautServlet`, `MicronautServletInitializer` (WAR) | `servlet-engine/build.gradle.kts` |
| package | `io.micronaut.servlet:micronaut-servlet-websocket` | WebSocket over Jakarta WebSocket | `src/main/docs/guide/websocket.adoc` |
| package | `io.micronaut.servlet:micronaut-servlet-processor` | Annotation processor for Servlet/Jakarta WebSocket annotations | `src/main/docs/guide/servletAnnotation.adoc` |
| package | `io.micronaut.servlet:micronaut-http-server-jetty` / `-tomcat` / `-undertow` / `-jdk` | Embedded HTTP server runtimes | `src/main/docs/guide/httpServer.adoc`, `settings.gradle` |
| package | `io.micronaut.servlet:micronaut-http-poja-common`, `-apache`, `-test` | HTTP over stdin/stdout | `src/main/docs/guide/httpPoja.adoc` |
| package | `io.micronaut.servlet:micronaut-servlet-bom` | Bill of materials | `servlet-bom/build.gradle` |
| other | `io.micronaut.runtime.server.EmbeddedServer` beans: `JettyServer`, `TomcatServer`, `UndertowServer`, `HttpServerEmbeddedServer` | Started with the application context; default ports follow `micronaut.server.*` | `http-server-jetty/.../JettyServer.java:52`, `http-server-tomcat/.../TomcatServer.java:44` |
| other | Configuration prefixes `micronaut.servlet`, `micronaut.servlet.compression`, `micronaut.servlet.websocket`, `micronaut.server.{jetty,tomcat,undertow,jdk}`, `poja.apache` | Typed configuration properties | `servlet-engine/.../MicronautServletConfiguration.java:45`, `servlet-websocket/.../ServletWebSocketConfiguration.java:39`, `http-poja-apache/.../ApacheRuntimeConfiguration.java:27` |
| other | Annotations `@ServletBean`, `@ServletFilterBean` | Register servlets/filters from `@Factory` methods | `servlet-api/src/main/java/io/micronaut/servlet/api/annotation/` |
| other | Servlet attribute `io.micronaut.servlet.APPLICATION_CONTEXT` | Shared `ApplicationContext` in `ServletContext` | `servlet-engine/.../DefaultMicronautServlet.java:52` |
| other | Servlet name `micronaut` (`DefaultMicronautServlet`) | Registered with `loadOnStartup=1` | `servlet-engine/.../DefaultMicronautServlet.java:40` |
| other | SPI `ServletWebSocketUpgrader` | Implemented by `servlet-websocket` | `servlet-core/.../websocket/ServletWebSocketUpgrader.java` |

HTTP routes served are those of the host application's controllers; this repository defines none (test controllers excluded).

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-http-server` | `api` dependency of core (router, `RouteExecutor`, `EmbeddedServer`) | `servlet-core/build.gradle.kts` |
| package | `io.micronaut:micronaut-router` | Routing | `servlet-core/build.gradle.kts` |
| package | `io.micronaut:micronaut-websocket` | WebSocket annotations and beans | `servlet-websocket/build.gradle` |
| package | `io.micronaut.reactor:micronaut-reactor` | Reactive support | `servlet-engine/build.gradle.kts` |
| package | `io.micronaut:micronaut-jackson-core` | JSON | `servlet-engine/build.gradle.kts` |
| package | `io.micronaut:micronaut-core-processor` | For the annotation processor | `servlet-processor/build.gradle.kts` |
| package | `jakarta.servlet:jakarta.servlet-api` | Servlet API (`libs.managed.servlet.api`) | `servlet-api/build.gradle.kts` |
| package | `org.apache.httpcomponents.core5:httpcore5` | HTTP parsing for POJA (`libs.apache.http.core5`) | `http-poja-apache/build.gradle` |
| package | `org.apache.tomcat.embed:tomcat-embed-core` | Embedded Tomcat | `http-server-tomcat/build.gradle` |
| package | `io.undertow:undertow-servlet` | Embedded Undertow | `http-server-undertow/build.gradle` |
| other | Jetty libraries (`libs.jetty.servlet`, `jetty.http2.server`, `jetty.alpn.server`) | Embedded Jetty | `http-server-jetty/build.gradle.kts` |
| other | `ch.qos.logback:logback-access-jetty12` (optional, `compileOnly`), `logback-core` | Jetty request log | `http-server-jetty/build.gradle.kts` |
| other | Optional/user-supplied: `jetty-ee10-websocket-jakarta-server`, `tomcat-embed-websocket`, `undertow-websockets-jsr`, `micronaut-http-netty`, `micronaut-reflection` | Enabled by presence on classpath | `servlet-websocket/build.gradle`, `servlet-core/build.gradle.kts` |
| other | Config read from micronaut-core: `micronaut.server.max-request-size`, `micronaut.server.max-request-buffer-size`, `micronaut.server.ssl.*`, `micronaut.server.http-version`, `micronaut.lifecycle.graceful-shutdown.enabled` | Standard Micronaut properties | `servlet-core/.../ServletHttpHandler.java:156`, `src/main/docs/guide/parity.adoc` |
| other | Executor `TaskExecutors.BLOCKING` | Bean named `blocking` | `servlet-core/.../ServletHttpHandler.java:142` |
| other | Maven Central, GitHub Pages, Sonar, Develocity | CI and publishing only | `.github/workflows/gradle.yml` |

No databases, queues or topics are used.
