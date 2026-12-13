---
title: servlet-core
summary: The container-agnostic ServletHttpHandler pipeline, exchange/request/response abstractions, EmbeddedServer base class, graceful shutdown tracking and file encoders shared by every runtime.
order: 20
sources:
  - servlet-core/src/main/java/io/micronaut/servlet/http/ServletHttpHandler.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/server/AbstractServletServer.java
  - servlet-core/src/main/java/io/micronaut/servlet/http/ServletConfiguration.java
  - servlet-core/build.gradle.kts
---

# servlet-core

Package `io.micronaut.servlet.http` (and `.server`, `.encoders`, `.websocket`) in `servlet-core/`. Artifact `io.micronaut.servlet:micronaut-servlet-core`. It `api`-depends on `io.micronaut:micronaut-http-server`; `micronaut-discovery-core`, `micronaut-json-core` and `micronaut-http-netty` are `compileOnly` (`servlet-core/build.gradle.kts`).

## Responsibilities

| Type | Role |
|---|---|
| `ServletHttpHandler<REQ,RES>` | Abstract handler. `service(REQ, RES)` calls the abstract `createExchange(...)`, then runs the Micronaut route pipeline (`RouteExecutor`, `Router`) and writes the response |
| `ServletExchange`, `ServletHttpRequest`, `ServletHttpResponse`, `MutableServletHttpRequest` | Runtime-neutral request/response views over native objects |
| `ServletBinderRegistry`, `ServletRequestBinder`, `ServletBodyBinder` | Argument binding against servlet-style requests |
| `BodyBuilder` / `DefaultBodyBuilder`, `ParsedBodyHolder`, `BodyReadFailures` | Request body parsing and failure mapping |
| `ServletResponseEncoder`, `encoders/{File,StreamFile,SystemFile}Encoder` | File responses (`SystemFile`, `StreamedFile`) |
| `StreamedServletMessage`, `NettyStreamedResponses` | Streamed bodies; the latter recognises responses coming from the Netty `ProxyHttpClient` (optional) |
| `ServletConfiguration` | Interface: `isAsyncFileServingEnabled`, `isAsyncSupported` (default true), `isEnableVirtualThreads` (default true), `getMinThreads`, `getMaxThreads` |
| `server/AbstractServletServer` | Base `EmbeddedServer` + `GracefulShutdownCapable`; marked `@Internal` |
| `server/HttpServerEmbeddedServer`, `HttpServerFactory`, `Jdk*` helpers | Support for the JDK `HttpServer` runtime (shutdown gate, executor ownership, SSL builder) |
| `websocket/ServletWebSocketUpgrader`, `WebSocketUpgradeRequestLifecycle` | SPI used by the handler to upgrade a request; implemented in [websocket](websocket.md) |

## Non-obvious behaviour

- **Response writing strategy** (`ServletHttpHandler.transfer`, around line 226). An already-complete body (`AvailableByteBody`) is written with a blocking write when the thread is the container's, or when it is at most `INLINE_WRITE_LIMIT` (16 KiB). Otherwise, if async is on, the body is streamed through `servletResponse.stream(...)` (a `WriteListener` in the engine). This keeps slow clients from blocking event-loop threads that happened to complete the response.
- **Headers**: `copyHeaders` replaces a header the container already set with the first value and appends the rest, rather than removing it, because some containers dislike removal.
- **Content-Length**: `writeBlocking` sets `Content-Length` from `body.expectedLength()`; streamed bodies are flushed per chunk (for SSE).
- **Graceful shutdown**: the handler counts `activeRequests` and exposes `getActiveRequests()` and `awaitIdle`. `AbstractServletServer.shutdownGracefully()` calls the per-container `stopAcceptingRequests()` (default no-op) then waits for the handler to drain. Enabled by `micronaut.lifecycle.graceful-shutdown.enabled`. Introduced in 6.2.0.
- **Body limits**: `bodySizeLimits()` reads `micronaut.server.max-request-size` and `max-request-buffer-size` from `HttpServerConfiguration`.
- **Events**: publishes `HttpRequestReceivedEvent` / `HttpRequestTerminatedEvent` through typed, memoized publishers.
- Blocking route work runs on the executor named `TaskExecutors.BLOCKING`, resolved lazily.
- Duplicated types: `servlet-engine` also contains `engine/server/AbstractServletServer` and `ServletStaticResourceConfiguration`; their relation to the `servlet-core` versions (migration vs. legacy) is not determined from the repository.

See [servlet-engine](servlet-engine.md) for the Servlet API subclass and [flows](../flows.md) for the request sequence.
