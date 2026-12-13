---
title: HTTP server (http, router, http-server, http-server-netty)
summary: The server-side HTTP stack — HTTP model, route table and matching, the transport-neutral RequestLifecycle with filters and error handling, the Netty server, HTTP/2 and HTTP/3, WebSocket, JSON binding, and the 5.3.0 loopback host check.
order: 50
sources:
  - http/build.gradle.kts
  - router/src/main/java/io/micronaut/web/router
  - http-server/src/main/java/io/micronaut/http/server/RequestLifecycle.java
  - http-server/src/main/java/io/micronaut/http/server/LoopbackHostCheck.java
  - http-server/src/main/java/io/micronaut/http/server/HttpServerConfiguration.java
  - http-server-netty/build.gradle.kts
  - http-server-netty/src/main/java/io/micronaut/http/server/netty/RoutingInBoundHandler.java
---

# HTTP server (http, router, http-server, http-server-netty)

## Layering

```mermaid
flowchart TD
  netty["http-server-netty<br/>NettyHttpServer, HttpPipelineBuilder,<br/>RoutingInBoundHandler, NettyRequestLifecycle"]
  server["http-server<br/>RequestLifecycle, RouteExecutor,<br/>HttpServerConfiguration, exception handlers"]
  router["router<br/>Router, DefaultRouter, RouteBuilder,<br/>UriRouteMatch, filter routes"]
  httpNetty["http-netty / http-netty-http3<br/>Netty codecs, ByteBody, HTTP/3 QUIC"]
  http["http<br/>HttpRequest, HttpResponse, MediaType,<br/>filters, MessageBodyHandler, @Controller"]
  ws["websocket"]
  json["json-core / jackson-databind"]
  ctx["context / inject"]

  netty --> server
  netty --> httpNetty
  server --> router
  router --> http
  httpNetty --> http
  ws --> http
  json --> http
  http --> ctx
```

| Module | Responsibility | Key types |
|---|---|---|
| `http` | Transport-neutral HTTP model, annotations (`@Controller`, `@Get`, `@Body`, ...), filter API (`GenericHttpFilter`, `FilterRunner`), body handlers (`MessageBodyHandlerRegistry`), `@RequestScope` | `HttpRequest`, `MutableHttpResponse`, `ByteBody` |
| `router` | Builds the route table from `@Controller` beans and functional route builders; matches requests; route-specific filters, versioning, static resources | `Router`, `DefaultRouter`, `DefaultRouteBuilder`, `AnnotatedMethodRouteBuilder`, `UriRouteMatch`, `RouteResolution`, `web.router.builder.*` |
| `http-server` | The request lifecycle independent of transport: host check, filters, routing, argument binding, invocation, status and error routes, `ExceptionHandler`s, CORS, multipart, files | `RequestLifecycle`, `RouteExecutor`, `HttpServerConfiguration` (`micronaut.server.*`) |
| `http-server-netty` | `EmbeddedServer` on Netty: listeners, TLS, HTTP/1.1, HTTP/2 and HTTP/3 pipelines, access log, compression, PROXY protocol, multipart, WebSocket upgrade | `NettyHttpServer`, `HttpPipelineBuilder`, `RoutingInBoundHandler`, `NettyHttpServerConfiguration` (`micronaut.server.netty.*`) |
| `http-netty`, `http-netty-http3`, `buffer-netty` | Netty codecs and byte bodies shared by server and client; HTTP/3 through `netty-codec-http3` + native QUIC | |
| `websocket` | `@ServerWebSocket` / `@ClientWebSocket` API | |
| `json-core`, `jackson-core`, `jackson-databind` | `JsonMapper` abstraction and its Jackson 3 (`tools.jackson`) implementation | |
| `http-validation` | Compile-time visitors that check routes, filters and WebSocket methods (missing or nullable parameters, client types, suspend + reactive returns) | `RouteValidationVisitor`, `FilterVisitor`, `WebSocketVisitor` |

## Request processing

`RoutingInBoundHandler` (`http-server-netty/.../RoutingInBoundHandler.java:100`) is the Netty `RequestHandler`. For each request it builds a `NettyHttpRequest`, publishes `HttpRequestReceivedEvent`, and runs a `NettyRequestLifecycle`. That class extends the transport-neutral `RequestLifecycle` (`http-server/.../RequestLifecycle.java:102`).

`RequestLifecycle.normalFlow(request)` (line 197) does the following:

1. **Loopback host check** (`checkLoopbackHost`, line 187). On a listener bound to a loopback address, a request whose `Host` is not local is answered `421 Misdirected Request` before any filter or route runs (`LoopbackHostCheck.check`, `LoopbackHostCheck.java:70`). Allowed extra names come from `micronaut.server.allowed-hosts-on-loopback`, and the check is switched off with `micronaut.server.loopback-host-check=false`. This defends against DNS rebinding. The Netty server performs it earlier, as each request arrives and with the configuration of the listener that received it (`NettyLoopbackHostCheck`). For that reason `NettyRequestLifecycle.checkLoopbackHost` returns `null` (`NettyRequestLifecycle.java:77`).
2. **Multipart gate.** If multipart is disabled, a `multipart/form-data` request gets 415.
3. **Pre-matching filters** (`router.findPreMatchingFilters`, `runServerFilters`, line 611).
4. **Route match** (`matchRoute`, line 740). If any route has body conditions, matching may stay *pending* until `BodyRouteSelector` has read the body. An asynchronous `RouteLocator` can also defer the match.
5. **Route filters** for the matched route (`router.findFilters(request, routeMatch)`).
6. **Execute the route** (`executeRoute`). It binds arguments (`fulfillArguments`), calls `RouteExecutor.callRoute`, and maps status exceptions to status routes.
7. **Errors** go to `onErrorNoFilter`. It unwraps `CompletionException`, maps JSON syntax errors, and tries error routes, then `ExceptionHandler` beans, then the default error response. `onWriteError` (5.3.0) does the same for failures that happen while writing the body, before anything has been sent.

Throughout, `ExecutionFlow.tryCompleteValue()` short-circuits synchronous results, so a blocking-free controller never touches Reactor.

### Threading

Controllers run on the Netty event loop unless they return blocking types or are annotated `@ExecuteOn` / `@Blocking`. In that case `RouteExecutor` offloads them to a named executor (`micronaut.executors.*`; virtual threads when available). `RoutingInBoundHandler` logs request listeners that take longer than 100 ms on the event loop (`SLOW_LISTENER_THRESHOLD_NANOS`).

## Routing details

- **Annotated routes.** `AnnotatedMethodRouteBuilder` reads `@Controller` and HTTP method annotations from executable methods of bean definitions. No reflection is involved.
- **Functional routes (experimental).** `web.router.builder.*` provides route groups, conditions, locators, templates and WebSocket routes (guide section `functionalRoutes`).
- **Filters.** Both `@ServerFilter` / `@RequestFilter` / `@ResponseFilter` methods and `HttpServerFilter` beans are supported (`AnnotatedFilterRouteBuilder`, `ServerFilterRouteBuilder`).
- **API versioning** is in `web.router.version`. **Static resources** are in `web.router.resource.StaticResourceResolver`.
- **Management endpoints** reuse the same route builder (see [Management](management.md)).

## Configuration

| Prefix | Class |
|---|---|
| `micronaut.server` | `HttpServerConfiguration` (`http-server/.../HttpServerConfiguration.java:75`): port, host, CORS (`cors`), `multipart`, `host-resolution`, `locale-resolution`, file and stream responses, loopback host check |
| `micronaut.server.netty` | `NettyHttpServerConfiguration`: `http2`, `http3`, `access-logger`, `worker`, listeners, PROXY protocol |
| `micronaut.application.training.warmup` | `TrainingWarmupConfiguration`, used for warm-up requests during training runs |

## Non-obvious behaviour

- **Netty leak detection is paranoid in tests** (`http-server-netty/build.gradle.kts`: `io.netty.leakDetection.level=paranoid`), and the module uses `micronaut-test-netty-leak`. Any `ByteBuf` handling change must release buffers correctly.
- **`@SameOrigin` routes (5.3.0)** answer 403 to a request whose `Origin` names neither the request's host and port nor a CORS-allowed origin (`http/src/main/java/io/micronaut/http/annotation/SameOrigin.java`). GET and HEAD are not checked. `micronaut.server.cors.origin-check=none` disables the check. Management endpoints carry it through `@Endpoint`.
- **Unconsumed streaming bodies** are discarded if the route will not run (`BasicHttpAttributes.discardUnconsumedBodies`, `RequestLifecycle.java:235`).
- **Access-log integration.** The current request is exposed to access-log elements through the channel attribute `NettyHttpRequest` (`RoutingInBoundHandler.ACCESS_LOG_REQUEST_ATTRIBUTE`). Micronaut Session's log element depends on this name.
- **Server TCKs.** `http-server-tck` and `http-tck` are published so that other server implementations (for example servlet-based ones in other repositories) can run the same tests. In this repository they run against Netty and JDK clients (`test-suite-http-server-tck-*`).

See [Flows](../flows.md) for the request sequence diagram, and [HTTP client](http-client.md) for the client side.
