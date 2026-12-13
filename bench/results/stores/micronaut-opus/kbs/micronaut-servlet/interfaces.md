---
title: Interfaces
summary: Maven artifacts, public APIs, SPIs, configuration namespaces and service-loader entries micronaut-servlet provides, and the libraries and containers it consumes at run time.
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - servlet-core/build.gradle.kts
  - servlet-engine/build.gradle.kts
  - servlet-websocket/build.gradle
  - servlet-processor/build.gradle.kts
  - http-server-jetty/build.gradle.kts
  - http-server-tomcat/build.gradle
  - http-server-undertow/build.gradle
  - http-poja-apache/build.gradle
  - http-poja-test/build.gradle
  - servlet-engine/src/main/resources/META-INF/services/jakarta.servlet.ServletContainerInitializer
provides:
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-bom"
    note: BOM for all modules below
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-core"
    note: Transport-neutral ServletHttpHandler pipeline and JDK HttpServer bootstrap
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-api"
    note: "@ServletBean, @ServletFilterBean, ServletAttributes"
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-engine"
    note: Jakarta Servlet implementation, DefaultMicronautServlet, WAR deployment
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-processor"
    note: Annotation processor for @WebServlet, @WebFilter, @WebListener, Jakarta WebSocket
  - kind: package
    name: "io.micronaut.servlet:micronaut-servlet-websocket"
    note: WebSocket on Jetty, Tomcat, Undertow via Jakarta WebSocket 2.1
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-server-jetty"
    note: Embedded Jetty 12 runtime
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-server-tomcat"
    note: Embedded Tomcat 11 runtime
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-server-undertow"
    note: Embedded Undertow runtime
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-server-jdk"
    note: Runtime on the JDK com.sun.net.httpserver.HttpServer
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-poja-common"
    note: POJA (stdin/stdout or inherited channel) base
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-poja-apache"
    note: POJA runtime using Apache HttpCore 5
  - kind: package
    name: "io.micronaut.servlet:micronaut-http-poja-test"
    note: Test support for POJA applications
consumes:
  - kind: package
    name: "io.micronaut:micronaut-http-server"
  - kind: package
    name: "io.micronaut:micronaut-router"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut:micronaut-jackson-core"
  - kind: package
    name: "io.micronaut:micronaut-websocket"
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
  - kind: package
    name: "io.micronaut:micronaut-inject-java"
    note: api dependency of micronaut-http-poja-test only
  - kind: package
    name: "io.micronaut:micronaut-discovery-core"
    note: optional (compileOnly)
  - kind: package
    name: "io.micronaut:micronaut-json-core"
    note: optional (compileOnly)
  - kind: package
    name: "io.micronaut:micronaut-http-netty"
    note: optional, only to recognise Netty client streamed responses
  - kind: package
    name: "io.micronaut:micronaut-reflection"
    note: optional, reflective Jakarta WebSocket codecs
  - kind: package
    name: "jakarta.servlet:jakarta.servlet-api"
  - kind: package
    name: "jakarta.websocket:jakarta.websocket-api"
    note: compileOnly, supplied by the container
  - kind: package
    name: "jakarta.websocket:jakarta.websocket-client-api"
    note: compileOnly, supplied by the container
  - kind: package
    name: "org.eclipse.jetty.ee10:jetty-ee10-servlet"
  - kind: package
    name: "org.eclipse.jetty.http2:jetty-http2-server"
  - kind: package
    name: "org.eclipse.jetty:jetty-alpn-server"
  - kind: package
    name: "org.eclipse.jetty:jetty-alpn-java-server"
  - kind: package
    name: "org.eclipse.jetty.ee10.websocket:jetty-ee10-websocket-jakarta-server"
    note: optional, application adds it for WebSocket on Jetty
  - kind: package
    name: "ch.qos.logback:logback-core"
  - kind: package
    name: "ch.qos.logback.access:logback-access-jetty12"
    note: optional Jetty access log implementation
  - kind: package
    name: "org.apache.tomcat.embed:tomcat-embed-core"
  - kind: package
    name: "org.apache.tomcat.embed:tomcat-embed-websocket"
    note: optional, application adds it for WebSocket on Tomcat
  - kind: package
    name: "io.undertow:undertow-servlet"
  - kind: package
    name: "io.undertow:undertow-websockets-jsr"
    note: optional, application adds it for WebSocket on Undertow
  - kind: package
    name: "org.apache.httpcomponents.core5:httpcore5"
---

# Interfaces

micronaut-servlet is a library. It exposes **no HTTP endpoints, topics or data stores of its own**: the HTTP routes served at runtime are those of the application that includes it. What crosses the repository boundary is Maven artifacts, their public Java APIs and SPIs, configuration namespaces, and service-loader registrations. All artifacts use group `io.micronaut.servlet`, version `6.2.3` (`gradle.properties`); artifact names are `micronaut-<module directory>` (`settings.gradle`, `useStandardizedProjectNames = true`).

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.servlet:micronaut-servlet-bom` | Bill of materials | `servlet-bom/build.gradle` |
| package | `io.micronaut.servlet:micronaut-servlet-core` | `ServletHttpHandler`, `ServletExchange`, `ServletHttpRequest/Response`, `AbstractServletServer`, `ServletServerFactory`, JDK `HttpServer` bootstrap | `servlet-core/build.gradle.kts` |
| package | `io.micronaut.servlet:micronaut-servlet-api` | `@ServletBean`, `@ServletFilterBean`, `ServletAttributes` | `servlet-api/build.gradle.kts` |
| package | `io.micronaut.servlet:micronaut-servlet-engine` | `DefaultMicronautServlet`, `DefaultServletHttpHandler`, `MicronautServletInitializer`, binders | `servlet-engine/build.gradle.kts` |
| package | `io.micronaut.servlet:micronaut-servlet-processor` | Annotation mappers and visitors | `servlet-processor/build.gradle.kts` |
| package | `io.micronaut.servlet:micronaut-servlet-websocket` | Servlet-container WebSocket support | `servlet-websocket/build.gradle` |
| package | `io.micronaut.servlet:micronaut-http-server-jetty` | Embedded Jetty runtime | `http-server-jetty/build.gradle.kts` |
| package | `io.micronaut.servlet:micronaut-http-server-tomcat` | Embedded Tomcat runtime | `http-server-tomcat/build.gradle` |
| package | `io.micronaut.servlet:micronaut-http-server-undertow` | Embedded Undertow runtime | `http-server-undertow/build.gradle` |
| package | `io.micronaut.servlet:micronaut-http-server-jdk` | JDK HttpServer runtime (`@Experimental`) | `http-server-jdk/build.gradle.kts` |
| package | `io.micronaut.servlet:micronaut-http-poja-common` | POJA base | `http-poja-common/build.gradle` |
| package | `io.micronaut.servlet:micronaut-http-poja-apache` | POJA runtime | `http-poja-apache/build.gradle` |
| package | `io.micronaut.servlet:micronaut-http-poja-test` | `TestingServerlessEmbeddedApplication` | `http-poja-test/build.gradle` |
| other (SPI) | `io.micronaut.servlet.http.ServletHttpHandler` | Subclass and implement `createExchange` to plug a new transport into the Micronaut request pipeline | `servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpHandler.java` |
| other (SPI) | `io.micronaut.servlet.http.websocket.ServletWebSocketUpgrader` | Implemented by `JakartaWebSocketUpgrader` | `servlet-core/src/main/java/io/micronaut/servlet/http/websocket/ServletWebSocketUpgrader.java` |
| other (SPI) | `io.micronaut.servlet.http.SSLSessionProvider` | Container-specific `SSLSession` lookup | `servlet-core/src/main/java/io/micronaut/servlet/http/SSLSessionProvider.java` |
| other (service loader) | `jakarta.servlet.ServletContainerInitializer` → `io.micronaut.servlet.engine.initializer.MicronautServletInitializer` | Bootstraps Micronaut in any Servlet 6 container (WAR) | `servlet-engine/src/main/resources/META-INF/services/jakarta.servlet.ServletContainerInitializer` |
| other (service loader) | `io.micronaut.inject.annotation.AnnotationMapper`, `io.micronaut.inject.visitor.TypeElementVisitor` | Processor registrations | `servlet-processor/src/main/resources/META-INF/services/` |
| other (servlet) | Servlet named `micronaut` (`DefaultMicronautServlet`) | Mapped to `micronaut.servlet.mapping` (default `/*`); context attribute `io.micronaut.servlet.APPLICATION_CONTEXT` | `servlet-engine/src/main/java/io/micronaut/servlet/engine/DefaultMicronautServlet.java` |
| other (config) | `micronaut.servlet.*`, `micronaut.servlet.compression.*`, `micronaut.servlet.websocket.*` | Servlet engine settings | `MicronautServletConfiguration`, `ServletCompressionConfiguration`, `ServletWebSocketConfiguration` |
| other (config) | `micronaut.server.jetty.*`, `micronaut.server.tomcat.*`, `micronaut.server.undertow.*`, `micronaut.server.jdk.*` | Per-runtime settings, each with an `enabled` flag | `JettyConfiguration`, `TomcatConfiguration`, `UndertowConfiguration`, `JdkHttpServerConfiguration` |
| other (config) | `poja.apache.*` | POJA settings | `ApacheServletConfiguration`, `ApacheRuntimeConfiguration` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-http-server` | api of servlet-core (Micronaut 5.2.22 BOM) | `servlet-core/build.gradle.kts` |
| package | `io.micronaut:micronaut-router` | Routing | `servlet-core/build.gradle.kts` |
| package | `io.micronaut.reactor:micronaut-reactor` | Reactive support | `servlet-core/build.gradle.kts`, `servlet-engine/build.gradle.kts` |
| package | `io.micronaut:micronaut-jackson-core` | servlet-engine | `servlet-engine/build.gradle.kts` |
| package | `io.micronaut:micronaut-websocket` | api of servlet-websocket | `servlet-websocket/build.gradle` |
| package | `io.micronaut:micronaut-core-processor` | servlet-processor | `servlet-processor/build.gradle.kts` |
| package | `io.micronaut:micronaut-inject-java` | api of http-poja-test | `http-poja-test/build.gradle` |
| package | `io.micronaut:micronaut-discovery-core`, `io.micronaut:micronaut-json-core`, `io.micronaut:micronaut-http-netty` | compileOnly / optional | `servlet-core/build.gradle.kts` |
| package | `io.micronaut:micronaut-reflection` | compileOnly; enables reflective Jakarta codecs | `servlet-websocket/build.gradle` |
| package | `jakarta.servlet:jakarta.servlet-api` | 6.1.0 | `servlet-engine/build.gradle.kts`, `gradle/libs.versions.toml` |
| package | `jakarta.websocket:jakarta.websocket-api`, `jakarta.websocket:jakarta.websocket-client-api` | 2.2.0, compileOnly | `servlet-websocket/build.gradle` |
| package | `org.eclipse.jetty.ee10:jetty-ee10-servlet`, `org.eclipse.jetty.http2:jetty-http2-server`, `org.eclipse.jetty:jetty-alpn-server`, `org.eclipse.jetty:jetty-alpn-java-server` | Jetty 12.1.14 | `http-server-jetty/build.gradle.kts` |
| package | `ch.qos.logback:logback-core` | Version forced for CVE-2025-11226 | `http-server-jetty/build.gradle.kts` |
| package | `ch.qos.logback.access:logback-access-jetty12` | Optional Jetty access log | `http-server-jetty/build.gradle.kts` |
| package | `org.eclipse.jetty.ee10.websocket:jetty-ee10-websocket-jakarta-server` | Optional (application adds for WebSocket) | `servlet-websocket/build.gradle` |
| package | `org.apache.tomcat.embed:tomcat-embed-core` | Tomcat 11.0.27 | `http-server-tomcat/build.gradle` |
| package | `org.apache.tomcat.embed:tomcat-embed-websocket` | Optional (WebSocket) | `servlet-websocket/build.gradle` |
| package | `io.undertow:undertow-servlet` | Undertow 2.3.27.Final | `http-server-undertow/build.gradle` |
| package | `io.undertow:undertow-websockets-jsr` | Optional (WebSocket) | `servlet-websocket/build.gradle` |
| package | `org.apache.httpcomponents.core5:httpcore5` | 5.4.4, POJA HTTP/1.1 parsing | `http-poja-apache/build.gradle` |
| other (JDK) | `com.sun.net.httpserver` (module `jdk.httpserver`) | JDK HTTP server | `servlet-core/src/main/java/io/micronaut/servlet/http/server/HttpServerFactory.java` |
| other (OS) | `System.inheritedChannel()` / stdin / stdout | POJA connection source (inetd, socket activation) | `http-poja-common/src/main/java/io/micronaut/http/poja/PojaHttpServerlessApplication.java` |
| other (config) | `micronaut.server.*` (port, host, context-path, max-request-size, multipart, cors, http-version, dual-protocol), `micronaut.ssl.*` / `micronaut.server.ssl.*` | Standard Micronaut server configuration read by all runtimes | `ServletServerFactory`, `HttpServerFactory` |
| other (env) | `HOST` | Fallback host when `micronaut.server.host` is unset | `servlet-core/src/main/java/io/micronaut/servlet/http/server/ServletServerFactory.java` |
| other (bean) | `ExecutorService` named `blocking` (`TaskExecutors.BLOCKING`) | Blocking IO executor; Jetty uses it for virtual threads, POJA replaces it | `DefaultServletHttpHandler`, `JettyFactory`, `ApacheExecutorServiceFactory` |
