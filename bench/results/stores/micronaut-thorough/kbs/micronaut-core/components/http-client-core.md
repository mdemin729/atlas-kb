---
title: HTTP client core (http-client-core)
summary: Client API shared by the Netty and JDK clients: HttpClient variants, @Client advice, HttpClientConfiguration defaults, service configuration, load balancing and outlier detection.
order: 43
sources:
  - http-client-core
---

# HTTP client core (`http-client-core`)

`http-client-core` (package `io.micronaut.http.client`) defines the client API and the parts of the client that do not depend on a transport. The Netty implementation is in `http-client` (see [HTTP stack](http-stack.md)); `http-client-jdk` is a second implementation. Model types come from [HTTP core](http-core.md). It does not depend on Netty: `HttpClientConfiguration.Http2ClientConfiguration` keeps the protocol's default window size (65535) as a literal for that reason.

## Client interfaces

| Interface | Style |
|---|---|
| `HttpClient` | Reactive Streams (`Publisher<HttpResponse<O>> exchange(request, bodyType, errorType)`); `toBlocking()` and, since 5.0, `toAsync()` (default `DefaultAsyncOverReactiveHttpClient`). Default error type `JsonError`. |
| `BlockingHttpClient`, `AsyncHttpClient` | Blocking and `CompletionStage` variants; `AsyncOverReactiveProxyHttpClient`, `DefaultAsyncHttpClient`, `DefaultAsyncOverRawHttpClient` adapt between them |
| `StreamingHttpClient` / `AsyncStreamingHttpClient` | Streaming bodies and data streams |
| `ProxyHttpClient` / `AsyncProxyHttpClient` | Forwarding a server request (`ProxyRequestOptions`) |
| `RawHttpClient` / `AsyncRawHttpClient` | Lowest-level request/response with `ByteBody` (`RawRequestOptions`, `RawRequestCookies`) |
| `sse.SseClient` | Server-sent events (`EventStreamDecoder`) |

Each style has a `*Factory`, a `*FactoryResolver` and a `*Registry` (`HttpClientFactory`, `HttpClientRegistry`, ...) so that implementations register through service loading and clients are cached by annotation metadata or configuration. `AbstractHttpClient` and `AbstractHttpClientFactory` hold the shared logic.

## Declarative clients

`@Client` (`annotation/Client.java`) is `@Introduction @Singleton`. Members: `value`/`id` (URL or service id), `path`, `errorType` (default `JsonError`), `configuration` (an `HttpClientConfiguration` class), `plaintextMode` (default `HTTP_1`; `h2c` is selectable), `alpnModes` (default `h2` then `http/1.1`), `definitionType` (experimental): `SERVER` reverses `@Produces`/`@Consumes` so one interface can serve both a controller and a client. `httpVersion` is deprecated and overrides the two mode settings when set.

`HttpClientIntroductionAdvice` (`interceptor/`, `@InterceptorBean(Client.class)`, `@BootstrapContextCompatible`) implements the methods:

- the per-method metadata (`ClientMethod`: HTTP method, error type, mapping) is computed once and cached through `context.getCachedValue`, recomputed when placeholder properties change;
- a call through `Closeable`/`AutoCloseable` disposes the client from `HttpClientRegistry`;
- other abstract methods go through `InterceptedMethod` so the result type picks the path: `PUBLISHER`, `COMPLETION_STAGE` or `SYNCHRONOUS` (which uses `toBlocking()`); Kotlin suspend functions re-apply the propagated context around setup;
- request binding runs through `HttpClientBinderRegistry`: annotated binders for `@Header`, `@QueryValue`, request attributes, `@Version`, then typed binders; the default `Accept` is JSON, and `Accept` is removed for `void` and `HEAD` calls;
- a method that is not mapped to an HTTP method falls through to `context.proceed()` for other introduction advice;
- `ReactiveClientResultTransformer` beans post-process reactive results.

## Configuration

`HttpClientConfiguration` defaults (constants in the class): read timeout 10 s, expect-continue timeout 1 s, read idle timeout 5 min, shutdown quiet period 1 ms and timeout 100 ms, max content length 10 MiB, max header size 8192, max initial line 4096, max chunk 8192, follow redirects on with at most 5, `exceptionOnErrorStatus` true, `allowBlockEventLoop` false, connection pool enabled (pool idle timeout unset), WebSocket compression enabled. Nested `http2`: `max-header-list-size` 8192, `initial-window-size` default 1 MiB (5.3.0; the protocol default is 65535), `initial-connection-window-size` unset by default (the Netty client passes it to `Http2ConnectionWindow`), and optional ping intervals for read, write and idle.

`DefaultHttpClientConfiguration` is the default bean; `ServiceHttpClientConfiguration` is `@EachProperty("micronaut.http.services")`, one per service id, extending the client configuration with `urls`, `path`, health check (`health-check` false by default, `health-check-uri` `/health`, interval 30 s, `health-check-all-unhealthy` `USE_ALL` by default), `load-balancer-strategy`, `load-balancer-key-header`, and outlier detection. `ServiceHttpClientFactory` and `ServiceHttpClientCondition` are the classes that create clients for these configurations (their logic was not read).

## Load balancing (`loadbalance`)

`LoadBalancer`/`AsyncLoadBalancer` select a `ServiceInstance` (from `discovery-core`). The package provides `FixedLoadBalancer`, round-robin balancers over a static instance list (`ServiceInstanceListRoundRobinLoadBalancer`) or over a `DiscoveryClient` (`DiscoveryClientRoundRobinLoadBalancer`), and `LoadBalancerStrategies`/`LoadBalancerKey`/`LoadBalancerSelection` for the configurable strategy (their logic was not read); `DefaultLoadBalancerResolver` resolves a balancer. `HealthCheckProber` is the active health check. `OutlierDetector` (5.3.0) ejects instances passively: `OutlierDetectionConfiguration` defaults are 5 consecutive transport failures, optional consecutive server errors (500 or above, default 0 = off), base ejection time 30 s, maximum ejection time 300 s, and at most 50% of the instances ejected at once; an ejection decision and the count of ejected instances are taken under one lock, and the "all unhealthy" behaviour follows `health-check-all-unhealthy`.

## Other packages

`bind` (client request binders), `filter` (`DefaultHttpClientFilterResolver` resolves `HttpClientFilter`s and `@ClientFilter` filters for a client or a request path), `multipart` (`MultipartBody`, `FilePart`, `StringPart`, `BytePart`, `InputStreamPart`), `exceptions` (`HttpClientResponseException`, `ReadTimeoutException`, `ContentLengthExceededException`, `StreamResetException`, `UnprocessedRequestException`, `NoHostException`, ...), `internal` (`ElementsResponse`, `RawResponseFuture` plumbing for the raw client), `interceptor.configuration` (client versioning configuration), `ClientAttributes`.

## Related

- Netty implementation and pools: [HTTP stack](http-stack.md).
- Test kit for client implementations: `http-client-tck` (run by `test-suite-http-client-tck-netty` and `-jdk`); see [HTTP server TCK](http-server-tck.md) for how the TCK pattern works.
