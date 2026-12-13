---
title: servlet-engine and servlet-api
summary: How Jakarta Servlet requests are adapted into the core handler, DefaultMicronautServlet, WAR deployment via MicronautServletInitializer, servlet annotations and servlet-specific binders.
order: 30
sources:
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/DefaultMicronautServlet.java
  - servlet-engine/src/main/java/io/micronaut/servlet/engine/initializer/MicronautServletInitializer.java
  - servlet-engine/build.gradle.kts
  - servlet-api/build.gradle.kts
  - src/main/docs/guide/servletAnnotation.adoc
---

# servlet-engine and servlet-api

## servlet-api

`servlet-api/` is tiny: `ServletAttributes` (request attribute names such as `SERVLET_CONFIG`, `SERVLET_CONTEXT`) and annotations `io.micronaut.servlet.api.annotation.ServletBean` and `ServletFilterBean`, which register servlets/filters from `@Factory` methods. It re-exports `servlet-core` and `jakarta.servlet-api` (`libs.managed.servlet.api`) as `api` dependencies.

## servlet-engine

Artifact `micronaut-servlet-engine`. Package `io.micronaut.servlet.engine`.

| Type | Role |
|---|---|
| `DefaultServletHttpHandler` | `ServletHttpHandler<HttpServletRequest, HttpServletResponse>` subclass |
| `DefaultServletHttpRequest` / `DefaultServletHttpResponse` / `DefaultMutableServletHttpRequest` | Wrap `jakarta.servlet.http` objects as core abstractions; cookies via `DefaultServletCookies`, `ServletCookieAdapter` |
| `DefaultMicronautServlet` | `@WebServlet(name="micronaut", loadOnStartup=1)` servlet that delegates `service()` to the handler |
| `initializer/MicronautServletInitializer` | `ServletContainerInitializer` for WAR deployment; registers Micronaut servlet and any `@WebServlet`/`@WebFilter`/`@WebListener` beans |
| `bind/*` | Binders for `HttpServletRequest`, `HttpServletResponse`, `ServletContext`, `ServletConfig`, `Part`/completed file uploads |
| `ServletStreamPublisher`, `LimitedInputStream`, `LazyDelegateInputStream` | Streaming and size-limited request body reading |
| `MicronautServletConfiguration` (`micronaut.servlet`), `ServletCompressionConfiguration` (`micronaut.servlet.compression`) | Configuration |
| `server/ServletContextEmbeddedServer` | Embedded server used when running inside an existing servlet context |

Dependencies: `servlet-api` (api), `micronaut-reactor`, `micronaut-jackson-core` (implementation), and `servlet-processor` as annotation processor (`servlet-engine/build.gradle.kts`).

## Context ownership in `DefaultMicronautServlet`

`init()` (`DefaultMicronautServlet.java:91`) looks for an `ApplicationContext` in the `ServletContext` attribute `io.micronaut.servlet.APPLICATION_CONTEXT`. If none exists it builds and starts one, marks itself `isContextOwner`, and stores it in the attribute; `destroy()` stops the context only if it owns it. This lets WAR deployments, embedded containers and Payara-style setups share a context (docs under `src/main/docs/guide/warDeployment/`).

## Important ordering rule

Servlet filters (`@WebFilter`, `@ServletFilterBean`) always run before the Micronaut servlet, and so before Micronaut filters; they cannot be placed after them (`src/main/docs/guide/servletAnnotation.adoc`). `@Order` controls registration order; default position is 0.

Annotation mapping is done at compile time by [servlet-processor](websocket.md#servlet-processor). Runtime-specific servers are in [server runtimes](server-runtimes.md).
