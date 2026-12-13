---
title: HTTP server (http-server module)
summary: Transport-independent server runtime: RequestLifecycle and RouteExecutor flow, error and status handling, CORS and origin checks, loopback host check, OPTIONS dispatch, configuration.
order: 42
sources:
  - http-server
---

# HTTP server (`http-server` module)

`http-server` (package `io.micronaut.http.server`) contains everything an HTTP server needs that does not depend on a transport. [`http-server-netty`](http-stack.md) subclasses `RequestLifecycle` and calls `RouteExecutor`; the `http-server-tck` module checks that behaviour ([HTTP server TCK](http-server-tck.md)). Contracts it builds on are in [HTTP core](http-core.md) and the `router` module.

| Package | Contents |
|---|---|
| `io.micronaut.http.server` | `RequestLifecycle`, `RouteExecutor`/`RouteExecution`, `BodyRouteSelector`, `HttpServerConfiguration`, `LoopbackHostCheck`, `OptionsFilter`, `ResponseLifecycle`, `ServerResponseAttributes`, `TrainingWarmup`, `CoroutineHelper` |
| `binding` | `RequestArgumentSatisfier`, `DefaultServerRequestBinderRegistry`, binders for body, path variables, forms, file uploads (`CompletedFileUploadBinder`, `StreamingFileUploadBinder`), `Publisher` bodies, `AsyncRequestBody`, basic auth, `Locale` |
| `cors` | `CorsFilter`, `CorsOriginConfiguration`, `OriginCheck`, `@CrossOrigin` and the cross-origin policy types |
| `exceptions` (+ `response`) | `ExceptionHandler` implementations and the error response pipeline (`ErrorResponseProcessor`, JSON/HTML/HATEOAS body providers) |
| `body`, `types.files` | File and stream response writers; `SystemFile`, `StreamedFile`, `CachedFile` |
| `multipart`, `stream`, `filter`, `util`, `util.locale`, `websocket`, `codec`, `annotation` | Form/multipart completion, SSE emitters and body streams, response header populators, host/client-address resolution with forwarded headers, locale resolution, WebSocket processor, `@PreMatching` |

## Request flow (`RequestLifecycle`)

`RequestLifecycle` (`http-server/.../RequestLifecycle.java`) "handles the full route processing lifecycle for a request". A transport subclasses it and overrides the hooks (`findFile`, `onPendingLocation`, `whenAbandoned`, `onFilteredRequest`, `onUnhandledError`, `checkLoopbackHost`).

```mermaid
flowchart TD
    nf["normalFlow(request)"] --> lh["checkLoopbackHost"]
    lh -->|"refused"| r421["421 response"]
    lh --> mp["multipart allowed?"]
    mp -->|"disabled and multipart/form-data"| r415["415 response"]
    mp --> pre["pre-matching filters"]
    pre --> match["matchRoute (Router)"]
    match --> body["BodyRouteSelector when body conditions exist"]
    body --> filters["filters of the matched route"]
    filters --> prr["provideRouteResponse"]
    prr -->|"no match"| miss["file, or onRouteMiss: 415, 406, 405, 404"]
    prr -->|"match"| exec["executeRoute: fulfill args, RouteExecutor.callRoute"]
    exec --> st["status route when code >= 400"]
    exec -->|"error"| err["error route, ExceptionHandler, default response"]
```

Order within `runServerFilters`: pre-matching filters, then `doRouteMatch` (which stores the match in `RouteAttributes` so later filters can read it), then, if the router reported a pending resolution because routes have body conditions, the body is read and `BodyRouteSelector` chooses (a body that meets no condition yields `404`, never `405`/`415`/`406`), then the filters that apply to the matched route, then `provideRouteResponse`. An asynchronous route locator that is still locating makes the request wait (`RouteLocator.pendingLocation`), with abandonment hooks so a closed connection stops the wait.

When no route matches (`onRouteMiss`):

1. a route selector rejection (`RouteRejections`) is answered as a failure of that route;
2. otherwise a static file is tried, only for `GET`/`HEAD` (other methods get `405`) and only on listeners that expose default routes;
3. otherwise the routes of the path for every method (`Router.findAny`) decide: a consumed-type mismatch gives `415` (`UnsupportedMediaException`), a produced-type mismatch `406` (`NotAcceptableException`), a different method `405` with `Allow`, else `404`.

A route that is a WebSocket route reached by a non-upgrade request gives `NotWebSocketRequestException`.

### Errors

`onErrorNoFilter` unwraps `CompletionException`/`ExecutionException`, turns a `ConversionErrorException` caused by a JSON syntax error into the syntax exception, and unwraps an `IOException` caused by an `HttpStatusException` or content-length violation. Then:

1. if the bean context is stopping or stopped, the answer is `503` (handlers of a stopped context cannot be resolved);
2. an error route for the exception (`RouteExecutor.findErrorRoute`, local to the declaring class first);
3. an `ExceptionHandler` bean found with `Qualifiers.byTypeArgumentsClosest(cause.getClass(), Object.class)`; it runs on the executor selected for its `handle` method;
4. an ignorable exception (client connection reset or closed, matching the `IGNORABLE_ERROR_MESSAGE` pattern) gives a throw-away `400` so filters still run;
5. otherwise `RouteExecutor.createDefaultErrorResponse`, after `onUnhandledError`.

`handleStatusException` runs a status route for any response with code `>= 400` unless the route itself is an error route. `onWriteError` handles a failure while the response body is written before anything was sent: request filters are not re-run, response filters run on the replacement. Every `ExceptionHandler` result is also tagged with the cause (`RouteAttributes.setException`). Handled exceptions are logged only if `micronaut.server.log-handled-exceptions` is true; the message in default error responses is governed by `ErrorResponseIncludeMessageMode` (default `NEVER`).

## `RouteExecutor`

`RouteExecutor` (`http-server/.../RouteExecutor.java`) turns a `RouteMatch` into a response. `execution(routeInfo)` prepares and caches a `RouteExecution` on the `DefaultRouteInfo` (custom route infos or a failed preparation use a compatibility path); `fulfillsDirectly` skips binders for handler-function routes whose arguments are the request as is plus path variables. `findExecutor` asks the `ExecutorSelector` using the `ThreadSelection` of `HttpServerConfiguration.getThreadSelection`; reactive results are subscribed and observed on that executor with the propagated context bound around each task (`applyExecutorToPublisher`). Kotlin suspend functions are driven through `CoroutineHelper`. Bodies of streaming arguments are released when the response completes (`releaseRouteBodies`, `releaseWhenStreamEnds`), and `BasicHttpAttributes.discardUnconsumedBodies` runs whenever a route will never consume them (binding failure, rejected execution). `resolveDefaultResponseContentType` picks the response type from `@Produces`, the accepted types and the selected media type of a route selector.

## Security-related behaviour (5.3.0)

- **Loopback host check** (`LoopbackHostCheck`): when `micronaut.server.loopback-host-check` is true (default) and the listener is bound to a loopback address (decided from `ServerHttpRequest.getListenerAddress()`, never from `Host`), a request whose single `Host` is not `localhost`, a subdomain of it, a loopback address, the configured host or in `micronaut.server.allowed-hosts-on-loopback` gets `421 Misdirected Request` with `Cache-Control: no-store`. A request without `Host` is not refused. The first refusal is logged at `WARN`, later ones at `DEBUG`. The Netty server runs the same check earlier (`NettyLoopbackHostCheck`); `RequestLifecycle.checkLoopbackHost` is for transports that do not.
- **Origin check** (`CorsFilter`, `OriginCheck`): `micronaut.server.cors.origin-check` defaults to `LOCALHOST`. `NONE` checks nothing (the "drive-by localhost" protection still applies unless `localhost-pass-through`), `ANNOTATED` checks routes marked `@SameOrigin` (management endpoints), `LOCALHOST` also checks every request to a loopback-bound listener, `ALL` checks every request. A checked request with an `Origin` header gets `403` unless the origin names the request's host and port or a matching CORS configuration allows it by name or pattern; "allow any origin" configurations do not count. Same-origin requests with origin `null` pass when `Sec-Fetch-Site: same-origin`.
- **CORS** configuration (`micronaut.server.cors.enabled`, default false; the origin checks above are other settings of the same block) is applied by `CorsFilter`; preflight requests are answered by a pre-matching `@RequestFilter` that looks up the routes of the path (`router.findAny`) and waits for asynchronous route locators; response headers are added by a `@ResponseFilter`. `CorsFilter` runs at `ServerFilterPhase.METRICS.after()`.
- **OPTIONS dispatch**: `OptionsFilter` (`micronaut.server.dispatch-options-requests`, default false) turns the `405` of a non-preflight `OPTIONS` request into `200` with `Allow` including `OPTIONS`.

## Configuration (`HttpServerConfiguration`, prefix `micronaut.server`)

Defaults visible in the class: `DEFAULT_PORT` 8080 and `DEFAULT_RANDOM_PORT` -1 (which one a running server uses is decided by the transport and the environment, not determined here), `max-request-size` and `max-request-buffer-size` 10 MiB, read/write/idle timeouts 5 minutes, date header on, `log-handled-exceptions` false, `dual-protocol` false, `http-to-https-redirect` false, `dispatch-options-requests` false, `max-params` 1024, `loopback-host-check` true, multipart `max-file-size` 1 MiB (`threshold` 10 MiB, `disk`/`mixed` false). `RoutingInBoundHandler` treats multipart as enabled unless `micronaut.server.multipart.enabled` is explicitly false.

`TrainingWarmup` and `TrainingWarmupConfiguration` exist for training runs (see `Micronaut.start` in [Inject, AOP and context runtime](inject-and-context.md)); their internals were not read.
