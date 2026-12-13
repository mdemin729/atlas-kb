---
title: servlet-engine
summary: Jakarta Servlet implementation of the core pipeline - DefaultMicronautServlet, DefaultServletHttpHandler, MicronautServletInitializer, servlet bean registration and WAR deployment.
order: 40
sources:
  - servlet-engine/build.gradle.kts
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/DefaultMicronautServlet.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/DefaultServletHttpHandler.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/DefaultServletHttpRequest.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/MicronautServletConfiguration.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/ServletCompressionConfiguration.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/initializer/MicronautServletInitializer.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/server/ServletContextEmbeddedServer.java
  - servlet-engine/src/main/resources/META-INF/services/jakarta.servlet.ServletContainerInitializer
  - servlet-api/src/main/java/io/micronaut/servlet/api/annotation/ServletBean.java
---

# servlet-engine

Artifact `io.micronaut.servlet:micronaut-servlet-engine`. Depends on `micronaut-servlet-api` and `jakarta.servlet:jakarta.servlet-api` (6.1.0) as api, `micronaut-reactor` and `micronaut-jackson-core` as implementation, and is compiled with `micronaut-servlet-processor` and `micronaut-graal` as annotation processors (`servlet-engine/build.gradle.kts`). It is the base of all four `http-server-*` runtimes and of WAR deployments.

## Main classes

| Class | Role |
|---|---|
| `DefaultMicronautServlet` | `HttpServlet` named `micronaut` (`Environment.MICRONAUT`), `loadOnStartup = 1`. `init()` reuses an `ApplicationContext` stored in the servlet context attribute `io.micronaut.servlet.APPLICATION_CONTEXT`, or builds and owns one. `service()` sets `ServletAttributes.SERVLET_CONFIG` / `SERVLET_CONTEXT` request attributes and delegates to `DefaultServletHttpHandler`. |
| `DefaultServletHttpHandler` | `@Singleton` `ServletHttpHandler<HttpServletRequest, HttpServletResponse>`. `createExchange` builds a `DefaultServletHttpRequest` with the blocking executor (`TaskExecutors.BLOCKING`), optional `SSLSessionProvider` and body size limits. An unparsable request URI (`InvalidRequestUriException`) is answered with `400` instead of escaping to the container. |
| `DefaultServletHttpRequest` / `DefaultServletHttpResponse` | Implement `ServletHttpRequest`/`ServletHttpResponse` (and `ServletExchange`) over the servlet objects. Async execution uses `startAsync()` and an `AsyncListener` (`ContainerAsyncExecution`); when async is supported the body is read through the shared streaming `ByteBody`, which applies the size limits. |
| `DefaultServletCookies`, `ServletCookieAdapter` | Cookie mapping. |
| `ServletStreamPublisher`, `LazyDelegateInputStream`, `LimitedInputStream` | Body streaming helpers. |
| `bind.*` | `DefaultServletBinderRegistry` (`@Replaces(DefaultRequestBinderRegistry)`), binders for `HttpServletRequest`, `HttpServletResponse`, `ServletConfig`, `ServletContext`, `Part`, and `CompletedPart` / file uploads. |
| `MicronautServletInitializer` | `ServletContainerInitializer` (also a `@Prototype` bean) that registers servlet, filter and listener beans. |
| `ServletContextEmbeddedServer` | `EmbeddedServer` bridge used when Micronaut runs inside an external container (WAR): only created when a `ServletContext` bean exists and no other `EmbeddedServer` does. |
| `MicronautServletConfiguration` | `micronaut.servlet.*` properties (below). |
| `ServletCompressionConfiguration` | `micronaut.servlet.compression.*`, consumed by each container factory. `@Experimental`. |

## Bean registration in the container (`MicronautServletInitializer.onStartup`)

1. Obtain the application context: injected (embedded mode) or built from the `ServletContext` (WAR mode). In WAR mode the servlet context is registered as a singleton and a non-root context path becomes `micronaut.server.context-path`.
2. Store the context under `io.micronaut.servlet.APPLICATION_CONTEXT` so `DefaultMicronautServlet` reuses it.
3. For each `jakarta.servlet.Servlet` bean: `ctx.addServlet(name, bean)` with URL patterns, `loadOnStartup`, `asyncSupported`, init params and multipart config from its `@WebServlet` / `@ServletBean` / `@MultipartConfig` metadata. `DefaultMicronautServlet` without explicit patterns gets `micronaut.servlet.mapping` plus any extra mappings (Tomcat adds the static resource mappings), and the `MultipartConfigElement` derived from `micronaut.server.multipart.*`. `@ServletSecurity`, or a `ServletSecurityElement` bean, is applied.
4. For each `jakarta.servlet.Filter` bean: `ctx.addFilter` with `@WebFilter` URL patterns, servlet names, dispatcher types (default `REQUEST`), init params and async flag.
5. Each `EventListener` bean with the `@WebListener` stereotype is added.
6. If a `ServletContextEmbeddedServer` exists it is started, `ServerStartupEvent` is published, and a `ServletContextListener` publishes `ServerShutdownEvent` and stops the context on `contextDestroyed`.

Servlets and filters become beans through `servlet-processor`: `WebServletMapper`, `WebFilterMapper` and `WebListenerMapper` turn `@WebServlet`/`@WebFilter`/`@WebListener` into `@Singleton` (with `@Named` when a name is given). `@ServletBean` and `@ServletFilterBean` from `servlet-api` do the same for factory methods.

## WAR deployment

`servlet-engine/src/main/resources/META-INF/services/jakarta.servlet.ServletContainerInitializer` lists `io.micronaut.servlet.engine.initializer.MicronautServletInitializer`, so any Servlet 6 container discovers it. `META-INF/web-fragment.xml` names the fragment `micronaut_servlet` with `metadata-complete="true"`. The guide covers external configuration, Payara and context paths in `src/main/docs/guide/warDeployment/`.

## Configuration

| Property | Default | Meaning |
|---|---|---|
| `micronaut.servlet.name` | `micronaut` | Servlet name |
| `micronaut.servlet.mapping` | `/*` | URL mapping of `DefaultMicronautServlet` |
| `micronaut.servlet.async-supported` | `true` | Register the servlet as async-capable (legacy alias `micronaut.server.testing.async`, deprecated) |
| `micronaut.servlet.async-file-serving-enabled` | `true` | Async file serving; effective only when async is supported. Tomcat forces it off. |
| `micronaut.servlet.enable-virtual-threads` | `true` | Use virtual threads for request handling where the runtime supports it |
| `micronaut.servlet.min-threads`, `micronaut.servlet.max-threads` | unset | Platform thread pool sizing |
| `micronaut.servlet.compression.enabled` | `true` | Container-native response compression |
| `micronaut.servlet.compression.threshold` | `1024` | Minimum response size in bytes |
| `micronaut.servlet.compression.content-types` | text/html, text/xml, text/plain, text/css, text/javascript, application/javascript, application/json, application/xml, application/xhtml+xml, image/svg+xml | Compressed content types |

Multipart: the container's `MultipartConfigElement` is built when `micronaut.server.multipart.enabled` is unset or `true` (location, max file size, `micronaut.server.max-request-size`, threshold). The constructor comment explains that following `isEnabled()` previously disabled multipart parsing entirely.

## Deprecated types

`io.micronaut.servlet.engine.server.AbstractServletServer`, `ServletServerFactory` and `ServletStaticResourceConfiguration` are deprecated for removal (since 5.2.0) in favour of the `io.micronaut.servlet.http.server` types in [servlet-core](servlet-core.md).
