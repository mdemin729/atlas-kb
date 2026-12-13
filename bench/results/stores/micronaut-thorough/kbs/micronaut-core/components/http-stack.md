---
title: HTTP stack
summary: How a request moves through router (route table, matching, error routes), http-server-netty (listeners, pipeline, handler) and the Netty client pools; links to the other HTTP pages.
order: 40
sources:
  - router
  - http-server-netty
  - http-client
  - http-client-jdk/src/main/java/io/micronaut/http/client/jdk/DefaultJdkHttpClient.java
  - http-server-netty/build.gradle.kts
  - http-client/build.gradle.kts
---

# HTTP stack

## Modules and where they are described

| Module | Responsibility | Page |
|---|---|---|
| `http` | Transport-neutral model: requests, responses, headers, media types, `ByteBody`, filters, URI templates, annotations | [HTTP core](http-core.md) |
| `router` | Route table and matching, route builders, versioning, static resource resolution | this page |
| `http-server` | Server abstractions: `RequestLifecycle`, `RouteExecutor`, binding, CORS, error handling | [HTTP server](http-server.md) |
| `http-server-netty` | Netty transport for the server | this page |
| `http-client-core` | Client API, declarative `@Client`, load balancing | [HTTP client core](http-client-core.md) |
| `http-client` | Netty implementation of the client | this page |
| `http-client-jdk` | Alternative client over `java.net.http` (`DefaultJdkHttpClient`, `JdkHttpClientFactory`, `JdkClientSslBuilder`); only its class names were examined | this page |
| `http-netty`, `http-netty-http3`, `websocket`, `http-validation` | Shared Netty code, optional HTTP/3 (QUIC), WebSocket API, validation hooks; not examined in detail | this page |
| `http-tck`, `http-server-tck`, `http-client-tck`, `dev-tck` | Shared test kits | [HTTP server TCK](http-server-tck.md) |

```mermaid
flowchart LR
    client["Client connection"] --> pipe["HttpPipelineBuilder pipeline"]
    pipe --> rib["RoutingInBoundHandler"]
    rib --> lc["NettyRequestLifecycle<br/>(RequestLifecycle)"]
    lc --> router["DefaultRouter / UriRouteSet"]
    lc --> filters["FilterRunner"]
    filters --> exec["RouteExecutor"]
    exec --> ctrl["Controller method"]
```

## Router (`router`, package `io.micronaut.web.router`)

### Building the table

`DefaultRouter` (`router/.../DefaultRouter.java`, a `@Singleton` implementing `Router` and `HttpServerFilterResolver`) is constructed from all `RouteBuilder` beans plus routes assembled without a builder (`AssembledRoutes`, 5.3.0). It rejects a second local route for the same status or error type with a `RoutingException`, and sorts filter routes into four lists: pre-matching or not, matching every request or conditional. When every filter route has a fixed order (`DefaultFilterRoute.fixedOrder()`, assembly-owned routes) it pre-sorts them once and precomputes the filters per HTTP method.

Routes come from:

- `AnnotatedMethodRouteBuilder`: for each executable method of a `@Controller` bean it resolves the route specs (`RouteDefinitions`), creates verb routes (`GET`, `POST`, ..., `QUERY`, custom methods), applies `@Consumes`/`@Produces`/port, and flags the implicit `HEAD` route created for a `@Get` (`markImplicitHead`). Methods annotated `@Error` become status routes (`status = ...`) or error routes (exception type from the annotation or the first `Throwable` argument), global or local to the declaring class.
- `AnnotatedFilterRouteBuilder`: filter beans (its internals were not read).
- `HttpRoutes` beans (experimental, 5.3.0): routes declared in code with the `router.builder` DSL (`HttpRouteBuilder`, groups, route locators including asynchronous ones that locate their target after the path is known).

### Matching

`UriRouteSet` is an immutable set, sorted by specificity per HTTP method (custom methods included; routes of "any method" are merged into each custom method). Per method it keeps a lookup table: with up to 16 routes it tries each directly, with more it builds a `RouteIndex`, a character trie over each route's required literal path prefix (`UriTemplateMatcher.getRequiredPrefix()`), plus an exact-path index. The index only skips routes that cannot match; each route's own matcher still decides.

When several routes match, `DefaultRouter.resolveAmbiguity` narrows them in this order: a `RouteMatchSelector` (experimental SPI, e.g. JAX-RS style selection; applies only when every candidate shares the same selector) or the default policy: routes that explicitly produce the preferred `Accept` type, then, for methods that permit a body, routes that explicitly consume the request content type, then the fewest path variables and longest raw segments (consistent with `UriTemplate.compareTo`); finally `ImplicitHeadRoutes.preferExplicit` drops implicit `HEAD` routes when an explicit route remains, so an explicit `@Head` does not cause a `DuplicateRouteException`. `Router.resolve` can return a pending resolution when routes have body conditions (`RequestCondition.Body`); the server then reads the body before choosing.

Status routes and error routes: `route(Class, Throwable)`/`findErrorRoute` look only at types that declare local error routes (`localErrorRouteTypes`), prefer the closest exception type and honour `Accept` and `produces` (without an `Accept` header the matches are split into routes producing everything and routes with specific `produces`).

### Other router features

- Route execution: `RouteExecutorSelector` picks the executor from `@ExecuteOn`, `@NonBlocking` or the event loop (`ThreadSelection.AUTO`); a missing named executor is a `SchedulerConfigurationException`.
- Versioning (`io.micronaut.web.router.version`): disabled unless `micronaut.router.versioning.enabled=true`; `micronaut.router.versioning.default-version` is used when no version resolves; resolvers read a header or a parameter.
- Static resources (`io.micronaut.web.router.resource`): `@EachProperty("micronaut.router.static-resources")` with `paths`, `mapping` (default `/**`), `pre-compressed` (default false), `cache-max-entries` (default 0) and `cache-max-entry-size` (default 65536 bytes). A path of exactly `classpath:` is rejected because it would expose class files.

## Netty server (`http-server-netty`, package `io.micronaut.http.server.netty`)

### Startup and shutdown

`DefaultNettyEmbeddedServerFactory` (`@Factory`, also `NettyEmbeddedServices`) assembles the collaborators and creates `NettyHttpServer` (`NettyEmbeddedServer`). `NettyHttpServer.start()` serializes with a pending context stop, then `startInternal`: starts the application context if this is the default server, creates worker and parent event loop groups, and binds each configured listener (`buildListenerConfigurations`; an implicit HTTP/3 listener takes the port number of the implicit HTTPS listener, as a UDP port, and a random HTTPS port is resolved first). If any listener `exposeDefaultRoutes=false`, or the router has exposed ports, default routes are hidden (`router.applyDefaultPorts(List.of())`) until every listener is bound and then restricted to the ports of those that expose them. Then it computes Alt-Svc targets (`AltSvcRequestHandler` adds the header to HTTPS responses unless the response has one), watches configuration for listener refresh, and fires startup events. A bind failure stops the server and then the application context outside the server lock. `stop` closes listening channels first, then accepted connections, then event loop groups it owns, then publishes `ServerShutdownEvent`; `stopServerOnly()` (used for CRaC) waits for the loops.

### Pipeline

`HttpPipelineBuilder` (one per listener kind) creates a `ConnectionPipeline` per connection:

1. outer handlers: optional pcap logging, PROXY protocol header handler (before TLS; its timeout is `getProxyProtocolTimeout()`, default 10 s), the TLS handler, an optional logging handler;
2. protocol: HTTP/1 (`HttpServerCodec`) unless the configured HTTP version is 2, in which case ALPN picks `h2` or `http/1.1` on TLS and plaintext uses h2c upgrade; QUIC/HTTP/3 uses `Http3.newQuicServerCodecBuilder` with the `http3.*` limits (defaults in `NettyHttpServerConfiguration`);
3. per stream: access logger, registered outbound handlers, a `HttpObjectAggregator` (`ClosingHttpObjectAggregator`) unless `server-type` is `STREAMED`, then `PipeliningServerHandler` (`HANDLER_MICRONAUT_INBOUND`) that decodes requests, handles compression and body limits and calls a `RequestHandler`. `RoutingInBoundHandler` is that handler, optionally wrapped by `AltSvcRequestHandler` and the WebSocket upgrade handler. `isLegacyMultiplexHandlers()` keeps the older Netty multiplex pipeline for HTTP/2.

Graceful shutdown is implemented per protocol (`Http2GracefulShutdown`, `Http3GracefulShutdown` send GOAWAY).

### Request path in `RoutingInBoundHandler.accept`

```mermaid
sequenceDiagram
    participant n as PipeliningServerHandler
    participant h as RoutingInBoundHandler
    participant l as NettyRequestLifecycle
    participant s as http-server RequestLifecycle
    n->>h: accept(ctx, request, body, outboundAccess)
    h->>h: NettyLoopbackHostCheck.refuse
    h->>h: reject major version other than 1 with 505
    h->>h: build NettyHttpRequest, publish HttpRequestReceivedEvent
    h->>l: handleNormal(request)
    l->>s: normalFlow, filters, route, error handling
    s-->>l: ExecutionFlow of HttpResponse
    l->>h: writeResponse
    h->>h: responseWritten, release request, HttpRequestTerminatedEvent
```

- `NettyLoopbackHostCheck.refuse` (5.3.0) answers `421` before anything else runs, with `Cache-Control: no-store`, when the listener is bound to a loopback address and the `Host` is not allowed; a request whose head failed to decode and has no host gets `400`/`413` without the application's error handlers. PROXY-protocol listeners are exempt. It is configured with `micronaut.server.loopback-host-check` and `micronaut.server.allowed-hosts-on-loopback` (see [HTTP server](http-server.md)).
- An invalid URI produces an error request for `/` handled like any exception; a decoder failure becomes `414` (`TooLongHttpLineException`), `413` or `400` in `NettyRequestLifecycle.handleNormal`.
- If nobody listens to `HttpRequestReceivedEvent` and the call is on the event loop, handling starts inline.
- `NettyRequestLifecycle` plugs Netty specifics into `RequestLifecycle`: static file lookup (`StaticResourceResolver` yielding `SystemFile` or `StreamedFile`), argument fulfilment that fails a decoder-failed request unless an error route handles it, abandonment hooks for pending route locators.
- The `HttpRequestTerminatedEvent` is published on the request event executor with the request's own propagated context; when the request scope is the only listener, it is skipped for requests that hold no request-scoped beans.

### Configuration

Server settings live under `micronaut.server.netty.*` (`NettyHttpServerConfiguration.PREFIX`, extending `HttpServerConfiguration` at `micronaut.server`), with nested `http2`, `http3`, `access-logger`, `worker`, `parent` and `responses.file`. Notable defaults: max initial line 4096, max header size 8192, max chunk 8192, header validation on, compression threshold 1024 and level 6, zero-copy file responses on, HTTP/3 off, form `max-fields` 128 and `max-buffered-bytes` 4 MiB.

## Netty client (`http-client`, package `io.micronaut.http.client.netty`)

`DefaultHttpClient` (public but `@Internal`) is a facade over the package-private `NettyHttpClient`, which extends `AbstractHttpClient` and implements the blocking/reactive, streaming, SSE, proxy, raw and WebSocket client interfaces of [HTTP client core](http-client-core.md). `NettyHttpClientFactory` and `DefaultNettyHttpClientRegistry` create and cache clients.

- `ConnectionManager` is the protocol side: bootstrap, TLS and ALPN, HTTP/1.1 and HTTP/2 multiplexing (`Http2FrameCodec`, the client `initialWindowSize` and `initialConnectionWindowSize` of `HttpClientConfiguration.Http2ClientConfiguration`, default window 1 MiB), WebSocket connect, per-request keys.
- `Pool` is the sealed pool API (`onNewConnectionFailure`, `createPendingRequest`, `createHttp1PoolEntry`, `createHttp2PoolEntry`, `shutdown`, `openConnection`). `Pool49` is the default (`ConnectionPoolConfiguration.PoolVersion.V4_9`): one local pool per event loop, global pending queue for requests not bound to a loop, optional `maxPendingAcquires` enforced with an atomic counter. `Pool40` is the 4.0 pool, deprecated since 5.3.0, used only with `V4_0` (logs a warning).
- `RetainedClientConnections` lets a development restart hand open connections to the next client generation (see [Development mode](dev-mode.md)).
- Streaming and timeouts: `StreamWriter`, `StreamedBodyPieces`, `StreamReadTimeoutHandler`, `RequestReadIdleTimeoutHandler`, `ResponseContentDecompressor`, `Http2PingSender`, `Http3StreamReset`.

## Testing notes

`http-server-netty` tests run with Netty leak detection `paranoid` and `--add-opens java.base/java.lang` (`http-server-netty/build.gradle.kts`). Native transports (epoll, kqueue, BoringSSL) are test dependencies with OS-specific classifiers.
