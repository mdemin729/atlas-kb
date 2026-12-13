---
title: HTTP core (http module)
summary: The transport-neutral http module: request/response model, ByteBody streaming, message body handlers, filters and ServerFilterPhase ordering, URI templates, annotations, @SameOrigin.
order: 41
sources:
  - http
---

# HTTP core (`http` module)

`http` (package `io.micronaut.http`, plus `io.micronaut.runtime.http`) is the contract layer shared by [`http-server`](http-server.md), [`http-client-core`](http-client-core.md), the Netty modules and the TCKs. It depends only on `core`, `inject`/`context` and Reactive Streams; no transport code lives here. Routing is in the separate `router` module ([HTTP stack](http-stack.md)).

## Package map

| Package | Contents |
|---|---|
| `io.micronaut.http` | `HttpRequest`, `HttpResponse`, `MutableHttpRequest`/`MutableHttpResponse`, `HttpHeaders`, `HttpStatus`, `HttpMethod`, `MediaType`, `HttpVersion`, `ServerHttpRequest` (exposes `byteBody()`, `getListenerAddress()`), wrappers (`HttpRequestWrapper`, `HttpResponseWrapper`), `BasicHttpAttributes`/`HttpAttributes` (request attributes), `PathVariables`, `SecFetch`/`Site`, factories (`HttpRequestFactory`, `HttpResponseFactory`) |
| `annotation` | `@Controller`, verb annotations (`@Get`, `@Post`, `@Put`, `@Patch`, `@Delete`, `@Head`, `@Options`, `@Trace`, `@Query`, `@CustomHttpMethod`), binding annotations (`@Body`, `@Header`, `@QueryValue`, `@PathVariable`, `@CookieValue`, `@Part`, `@RequestBean`, `@RequestAttribute`), `@Consumes`/`@Produces`, `@Status`, `@Error`, `@RouteCondition`, filter annotations (`@ServerFilter`, `@ClientFilter`, `@Filter`, `@RequestFilter`, `@ResponseFilter`, `@FilterMatcher`), `@SameOrigin` |
| `body` | `ByteBody` and friends, `MessageBodyReader`/`MessageBodyWriter`/`MessageBodyHandler`, registries, `BodyElements`, `AsyncRequestBody`, `FormOptions` |
| `filter` | `HttpServerFilter`, `HttpClientFilter`, `FilterRunner`, `GenericHttpFilter`, `ServerFilterPhase`, `FilterChain`, `MethodFilter`, `BaseFilterProcessor` |
| `bind` | `RequestBinderRegistry`, `ServerRequestBinderRegistry`, `DefaultRequestBinderRegistry` |
| `uri` | `UriTemplate`, `UriMatchTemplate`, `UriBuilder`, `QueryStringDecoder`, `RouteTemplate` |
| `cookie`, `form`, `multipart`, `sse`, `hateoas`, `cachecontrol`, `ssl`, `codec`, `context`, `expression`, `reactive.execution`, `converters`, `exceptions`, `resource`, `simple`, `util` | Cookie encoding and `SameSite`, form/multipart model, `SseEmitter`/`Event`, `JsonError`/`VndError`/`Link`, `CacheControl`, SSL configuration and certificate providers, legacy codecs, context-path providers and `ServerHttpRequestContext`, route-condition expression context, `ReactiveExecutionFlow` bridge, type converters |
| `io.micronaut.runtime.http.scope` / `.codec` | Request scope and codec registration |

## `ByteBody`: streaming bodies

`ByteBody` (`http/.../body/ByteBody.java`, experimental, `sealed`) is a stream of bytes from a connection that may be fully buffered or streamed. Rules that matter when writing filters or handlers:

- A body supports exactly one *primary* operation (`toInputStream()`, `toByteArrayPublisher()`, `toReadBufferPublisher()`, `toReadBufferElements()`, `buffer()`, ...), and after it no other primary operation or `split()` is allowed.
- Before that, `split()` returns an independent `CloseableByteBody`; it must be closed if no terminal operation is performed, otherwise memory leaks or the connection stalls.
- `split()` is `split(SplitBackpressureMode.SLOWEST)`: both bodies must be read at the same time. A filter that buffers its copy fully before the route reads the original must use `SplitBackpressureMode.FASTEST`, otherwise the server stops reading after its initial window (about 64 KiB on Netty), `Expect: 100-continue` never gets answered and the request hangs until the idle timeout. `BaseFilterProcessor` binds `@Body` arguments of filters with `FASTEST` splits for this reason.
- `expectedLength()` may move from empty to known; `allowDiscard()` lets upstream drop unread data only if every consumer allows it.

## Message body handlers

`DefaultMessageBodyHandlerRegistry` (`@Singleton`, `@BootstrapContextCompatible`) finds a reader or writer by `(Argument type, media types)`:

1. the media types are expanded with the types of any `CodecConfiguration` whose `additional-types` contains them (resolving the named `MediaTypeCodec`);
2. candidates are all `MessageBodyReader`/`MessageBodyWriter` beans filtered by a `MediaTypeQualifier` on `@Consumes` (readers) or `@Produces` (writers) and by type matching, covariant for readers and contravariant for writers;
3. `MessageBodyHandlerSelector` beans may choose; otherwise the first candidate whose `isReadable`/`isWriteable` accepts one of the media types wins.

`ContextlessMessageBodyHandlerRegistry` is a variant that needs no bean context; `NettyHttpClient` references it (how it is wired was not read).

## Filters

Server and client filters share `FilterRunner` (`http/.../filter/FilterRunner.java`): request filters run first to last until one produces a response or the terminal `responseProvider` (the route or the client call) runs; response filters then run in reverse order and may replace the response. Pre-matching filters run before route matching and can change the request; filters after the match are found with `Router.findFilters(request, routeMatch)`. `GenericHttpFilter` is sealed; every implementation is `Ordered`, so unordered filters cannot be sorted (`FilterRunner.sort` throws). `FilterRunner.closeDiscarded` closes responses discarded after a Reactor cancel.

`ServerFilterPhase` gives each phase a 1000-wide order range (`before()`/`order()`/`after()`):

| Phase | order | before | after |
|---|---|---|---|
| `FIRST` | -1000 | -1249 | -750 |
| `METRICS` | 9000 | 8751 | 9250 |
| `TRACING` | 19000 | 18751 | 19250 |
| `SESSION` | 29000 | 28751 | 29250 |
| `SECURITY` | 39000 | 38751 | 39250 |
| `RENDERING` | 49000 | 48751 | 49250 |
| `LAST` | 59000 | 58751 | 59250 |

Known users: `CorsFilter` runs at `METRICS.after()`, `OptionsFilter` ten after that, the management `EndpointsFilter` at `SECURITY.order()`, the development `DevGateFilter` at `SECURITY.after()`.

`BaseFilterProcessor` turns `@ServerFilter`/`@ClientFilter` beans into filters: each `@RequestFilter`/`@ResponseFilter` method gets its arguments bound through a `RequestBinderRegistry`, `@Body` arguments (`ByteBuffer`, `byte[]` or `String`) are bound from a split of the byte body, and server filters can select their executor (`ExecutorSelector`, `@ExecuteOn`).

## `@SameOrigin`

`@SameOrigin` (5.3.0) marks routes whose requests the server accepts only from their own origin: a request carrying `Origin` is answered with 403 unless the origin names the request's host and port or a CORS configuration allows it by name. It is an inherited stereotype; the management `@Endpoint` annotation carries it. Browsers do not send `Origin` on cross-site `GET`/`HEAD` navigations, so such routes must not change state. A same-origin `null` origin is accepted when the browser sends `Sec-Fetch-Site: same-origin`. Enforcement is in `CorsFilter` ([HTTP server](http-server.md)).

## URI templates

`UriTemplate` parses and expands URI templates; `UriMatchTemplate` adds `match(URI)`: a template without variables whose pattern equals the quoted template matches by string equality, others compile a regex whose variable pattern is `([^/?#(?!{)&;+]...)`. The router orders routes with the segment counts these templates expose.

## Related

- Server side: [HTTP server](http-server.md) and [HTTP stack](http-stack.md).
- Client side: [HTTP client core](http-client-core.md).
