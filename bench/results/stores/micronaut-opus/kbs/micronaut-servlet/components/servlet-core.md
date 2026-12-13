---
title: servlet-core
summary: The transport-neutral request pipeline (ServletHttpHandler, ServletExchange), server base classes, file encoders and the JDK HttpServer bootstrap that every runtime builds on.
order: 30
sources:
  - servlet-core/build.gradle.kts
  - servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpHandler.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpRequest.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/ServletExchange.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/server/AbstractServletServer.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/server/ServletServerFactory.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/server/HttpServerFactory.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/server/HttpServerEmbeddedServer.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/server/JdkServerShutdownGate.java
---

# servlet-core

Artifact `io.micronaut.servlet:micronaut-servlet-core`. It does **not** depend on `jakarta.servlet`; it depends on `micronaut-http-server` (api), `micronaut-router` and `micronaut-reactor`, with `micronaut-discovery-core`, `micronaut-json-core` and `micronaut-http-netty` as compile-only optional dependencies (`servlet-core/build.gradle.kts`). The Netty dependency is only used to recognise streamed responses produced by the Netty HTTP client (`NettyStreamedResponses`).

## Public surface

| Type | Package | Purpose |
|---|---|---|
| `ServletHttpHandler<REQ, RES>` | `io.micronaut.servlet.http` | Abstract handler; subclasses implement `createExchange(REQ, RES)`. Entry points `service(REQ, RES)`, `service(ServletExchange)`, `exchange(...)`. Also `getActiveRequests()` and `awaitIdle()` for graceful shutdown. |
| `ServletExchange<Req, Res>` | same | Pairs a `ServletHttpRequest` and `ServletHttpResponse`; `Closeable`. |
| `ServletHttpRequest<N, B>` | same | Extends Micronaut `HttpRequest`; exposes `getInputStream()`, `getReader()`, `getNativeRequest()`, `isAsyncSupported()`, `executeAsync(AsyncExecutionCallback)`. |
| `ServletHttpResponse<N, B>` | same | Extends `MutableHttpResponse`; `getNativeResponse()`, `getOutputStream()`, `getWriter()`, `stream(...)`, `isCommitted()`. |
| `ServletConfiguration` | same | Runtime-neutral settings: async support, async file serving, virtual threads, min/max threads; `ServletConfiguration.DEFAULT`. |
| `BodyBuilder` / `DefaultBodyBuilder` | same | Builds a body object from a request input stream. |
| `SSLSessionProvider` | same | Extracts the `SSLSession` from container-specific request attributes (e.g. `JettySSLSessionProvider`). |
| `ServletBinderRegistry`, `ServletBodyBinder`, `ServletRequestBinder` | same | Argument binding base types. |
| `FileEncoder`, `StreamFileEncoder`, `SystemFileEncoder` | `io.micronaut.servlet.http.encoders` | Write `StreamedFile` / `SystemFile` responses. |
| `AbstractServletServer<T>` | `io.micronaut.servlet.http.server` | Base `EmbeddedServer` + `GracefulShutdownCapable` for every runtime. `@Internal`. |
| `ServletServerFactory` | same | Base factory: SSL context building (`SslBuilder<SSLContext>`), `getConfiguredHost()`, `getConfiguredPort()`, `getContextPath()`, static resource configs. `@Internal`. |
| `ServletStaticResourceConfiguration` | same | Static resource mapping, rejects a bare `classpath:` path. |
| `ServletWebSocketUpgrader` | `io.micronaut.servlet.http.websocket` | SPI implemented by `servlet-websocket` (`JakartaWebSocketUpgrader`). |

## The request pipeline (`ServletHttpHandler`)

`service(ServletExchange)` (`servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpHandler.java:376`):

1. Increments `activeRequests` and builds a `requestTerminated` runnable that runs **exactly once** on every exit path: decrements the counter (completing `awaitIdle()` futures), publishes `HttpRequestTerminatedEvent`, and closes the exchange (which deletes multipart temp files).
2. Publishes `HttpRequestReceivedEvent`.
3. If `ServletWebSocketUpgrader.isWebSocketUpgrade(req)` and an upgrader bean exists, takes the WebSocket path (see [WebSocket](websocket.md)).
4. Otherwise creates a `ServletRequestLifecycle` (subclass of Micronaut's `RequestLifecycle`) and runs `handleNormal(req)`, which routes, runs filters and the controller.
5. The `HttpResponse` is encoded by `ServletResponseLifecycle.encodeHttpResponseSafe` into a `ByteBodyHttpResponse`, unless the controller already committed the native response.
6. `transfer(...)` copies status and headers (replacing a header the container already set, rather than removing it) and writes the body.

Execution mode:

- **Async** (`isAsyncSupported()`): `executeAsync` starts the container's async context; `ctx.onEndedByContainer(finish)` makes timeouts and disconnects still release the request; completion is guarded by `completeOnce`.
- **Blocking**: waits on the `CompletableFuture` on the container thread.

Body writing:

- Empty `AvailableByteBody` → nothing written (a controller may have written manually).
- Complete body and (on container thread, or length ≤ `INLINE_WRITE_LIMIT` = 16 KiB) → blocking `transferTo`.
- Otherwise in async mode → `servletResponse.stream(body)` through a `WriteListener`, so slow clients do not stall an event loop.
- Streaming bodies in blocking mode are flushed every 8 KiB chunk so event streams are seen promptly.

Errors while encoding are logged and produce a bare `500` (`handleFallback`).

`bodySizeLimits()` exposes `micronaut.server.max-request-size` and `micronaut.server.max-request-buffer-size` as `BodySizeLimits` for runtimes to apply while reading bodies.

## Server base classes

`AbstractServletServer.start()` starts the application context if needed, calls `startServer()` and publishes `ServerStartupEvent`. `stop()` calls `stopServer()`, publishes `ServerShutdownEvent` and stops the context. `shutdownGracefully()` calls `stopAcceptingRequests()` (a no-op by default) and returns `ServletHttpHandler.awaitIdle()`; `reportActiveTasks()` reports `getActiveRequests()`.

`DiscoveryServerStartedEventPublisher` (guarded by `@Requires(classes = {ServiceInstance, ServiceReadyEvent})`) publishes the service-discovery ready event, a responsibility the deprecated `servlet-engine` `AbstractServletServer` handled inline.

`ServletServerFactory.getConfiguredPort()` uses `micronaut.server.port`, mapping `-1` to a random port, and defaults to `8080`, or `0` (random) in the `test` environment. `getConfiguredHost()` falls back to the `HOST` environment variable, then `localhost`.

## JDK `HttpServer` bootstrap

These classes live here (not in `http-server-jdk`) and are all guarded by `micronaut.server.jdk.enabled` (default `true`):

| Class | Role |
|---|---|
| `HttpServerFactory` | `@Factory` creating the `com.sun.net.httpserver.HttpServer` (or `HttpsServer` when `micronaut.ssl.enabled`) when an `HttpHandlerPath` bean exists. Binds to `micronaut.server.host` if set. |
| `RootHttpHandlerPath` | Maps the single `HttpHandler` bean to `/` when no other `HttpHandlerPath` exists. |
| `HttpServerEmbeddedServer` | `EmbeddedServer` for the JDK server; shuts down the executor it owns on stop (`JdkServerExecutorOwnership`). |
| `JdkServerShutdownGate` | First `com.sun.net.httpserver.Filter` on every context; after graceful shutdown starts, answers `503` with `Connection: close`. |
| `JdkSslContextBuilder` | Builds the `SSLContext` from `micronaut.server.ssl`. |

Executor choice (`HttpServerFactory.createExecutor`): virtual-thread-per-task when `enable-virtual-threads` is on (thread names `micronaut-jdk-server-N`); otherwise a bounded `ThreadPoolExecutor` sized by `max-threads` (default 200) with a queue of 4×threads and `CallerRunsPolicy`, so overload pushes back on the accept loop instead of filling the heap. When TLS is enabled the server is HTTPS-only on `micronaut.server.ssl.port`; there is no extra plain-text listener.

All `com.sun.net.httpserver.Filter` beans are added to every context in bean order; that is how the JDK access log (`AccessLogFilter` in `http-server-jdk`) is installed.
