---
title: Reactor HTTP client module
summary: The reactor-http-client module - ReactorHttpClient, streaming, SSE, proxy and WebSocket client interfaces, their Bridged adaptors and @Secondary factories, and 404-to-empty handling.
order: 40
sources:
  - reactor-http-client/build.gradle
  - reactor-http-client/src/main/java/io/micronaut/reactor/http/client
  - reactor-http-client/src/test/groovy/io/micronaut/reactor/http/client/ReactorClientInjectSpec.groovy
  - test-suite/src/test/java/io/micronaut/reactor/docs/HeadlineClient.java
---

# Reactor HTTP client module

Gradle project `reactor-http-client`, published as `io.micronaut.reactor:micronaut-reactor-http-client`. It exposes the Micronaut HTTP client family with Reactor return types. It has `api` dependencies on the [core module](reactor-core.md) and `io.micronaut:micronaut-http-client` (`reactor-http-client/build.gradle`), so adding it brings both onto an application's classpath.

## Public interfaces

All in `io.micronaut.reactor.http.client` unless noted. Each extends the Micronaut interface and narrows return types; each has static `create(URL)` and `create(URL, HttpClientConfiguration)` methods for use outside an application context.

| Interface | Extends | Reactor-typed methods |
|---|---|---|
| `ReactorHttpClient` | `io.micronaut.http.client.HttpClient` | `exchange(...)` → `Mono<HttpResponse<O>>`, `retrieve(...)` → `Mono<O>` / `Mono<String>` |
| `ReactorStreamingHttpClient` | `ReactorHttpClient`, `StreamingHttpClient` | `dataStream` → `Flux<ByteBuffer<?>>`, `exchangeStream` → `Flux<HttpResponse<ByteBuffer<?>>>`, `jsonStream` → `Flux<Map<String,Object>>` / `Flux<O>` |
| `ReactorSseClient` | `io.micronaut.http.client.sse.SseClient` | `eventStream(...)` → `Flux<Event<B>>` |
| `proxy.ReactorProxyHttpClient` | `ProxyHttpClient` | `proxy(HttpRequest)` → `Flux<MutableHttpResponse<?>>` |
| `websocket.ReactorWebSocketClient` | `io.micronaut.websocket.WebSocketClient` | `connect(...)` → `Flux<T extends AutoCloseable>` |

The `create(...)` javadoc warns that such clients are not managed by dependency injection and the caller must close them (`ReactorHttpClient.java:103`).

## Internal structure

```mermaid
flowchart LR
    subgraph factories["@Factory classes"]
        f1["ReactorHttpClientFactory"]
        f2["sse.ReactorSseClientFactory"]
        f3["proxy.ReactorProxyHttpClientFactory"]
        f4["websocket.ReactorWebSocketClientFactory"]
    end
    subgraph registries["Micronaut registries"]
        r1["StreamingHttpClientRegistry"]
        r2["SseClientRegistry"]
        r3["ProxyHttpClientRegistry"]
        r4["WebSocketClientRegistry"]
    end
    subgraph bridges["Bridged adaptors"]
        b1["BridgedReactorStreamingHttpClient"]
        b2["BridgedReactorSseClient"]
        b3["BridgedReactorProxyHttpClient"]
        b4["BridgedReactorWebSocketClient"]
    end
    f1 --> r1
    f2 --> r2
    f3 --> r3
    f4 --> r4
    f1 -->|"new"| b1
    f2 -->|"new"| b2
    f3 -->|"new"| b3
    f4 -->|"new"| b4
```

### Factories

Each factory takes the matching Micronaut client registry in its constructor and exposes one `@Bean @Secondary` method with the signature `(@Nullable InjectionPoint, @Parameter @Nullable LoadBalancer, @Parameter @Nullable HttpClientConfiguration, BeanContext)`. It calls `clientRegistry.resolve*Client(...)` and wraps the result in a bridge (`ReactorHttpClientFactory.java:59`, `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/sse/ReactorSseClientFactory.java:57`, `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/proxy/ReactorProxyHttpClientFactory.java:55`, `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/websocket/ReactorWebSocketClientFactory.java:56`).

Passing the `InjectionPoint` lets the registry honour `@Client("...")` and `@Client` configuration on the injection site, so injected Reactor clients get the same per-service configuration and load balancing as plain Micronaut clients.

There is **no factory method returning `ReactorHttpClient`**. Injection of `ReactorHttpClient` is satisfied by the `ReactorStreamingHttpClient` bean, because that interface extends `ReactorHttpClient`. `ReactorClientInjectSpec.groovy` verifies that all five types can be injected.

### Bridges

The bridges are `@Internal` and (except `BridgedReactorSseClient`, which is `public`) package-private. They hold the delegate and wrap every result with `Mono.from(...)` or `Flux.from(...)`. Lifecycle methods (`start`, `stop`, `close`, `isRunning`, `toBlocking`) delegate directly. `BridgedReactorStreamingHttpClient` extends `BridgedReactorHttpClient`. `BridgedReactorSseClient.close()` closes the delegate only if it implements `AutoCloseable`.

Overloads that take an `errorType` and are declared to return `Publisher` in the Micronaut interface (`dataStream(request, errorType)`, `exchangeStream(request, errorType)`, `jsonStream(request, type, errorType)`, `eventStream(request, eventType, errorType)`) keep the `Publisher` return type in the signature, but the bridges return a `Flux` instance at runtime.

### Non-obvious behaviour

- `BridgedReactorHttpClient.retrieve(request, bodyType, errorType)` delegates to `httpClient.retrieve(request, bodyType)` and **drops `errorType`** (`BridgedReactorHttpClient.java:63`). Custom error body types passed to this overload are not forwarded. By contrast `exchange(request, bodyType, errorType)` forwards it.
- In the `ReactorHttpClient` interface, `retrieve(request, Class)`, `retrieve(request)` and `retrieve(String)` default methods route through the three-argument `retrieve` with `DEFAULT_ERROR_TYPE` (`ReactorHttpClient.java:77`). The bridge overrides them all to call the delegate directly, so those defaults only matter for other implementations.

## 404 handling for declarative clients

`ReactorReactiveClientResultTransformer` (`ReactorReactiveClientResultTransformer.java:39`) is a `@Singleton` `ReactiveClientResultTransformer`, indexed for discovery and active when `Mono` is on the classpath. Micronaut's declarative `@Client` interfaces apply it to their reactive results:

| Result type | Behaviour on `HttpClientResponseException` with status `NOT_FOUND` | Other errors |
|---|---|---|
| `Mono` | becomes `Mono.empty()` | re-emitted with `Mono.error` |
| `Flux` | becomes `Flux.empty()` | re-emitted with `Flux.error` |
| anything else | returned unchanged | — |

So a declarative client method returning `Mono<Book>` completes empty on 404 instead of failing.

## Usage example

The guide example (`test-suite/src/test/java/io/micronaut/reactor/docs/HeadlineClient.java`, mirrored in Kotlin, Groovy and Python test suites) injects `ReactorHttpClient`, `ReactorSseClient` and `ReactorStreamingHttpClient` and calls `retrieve`, `eventStream(..., String.class)` and `jsonStream` against a test controller at `/headlines/latest`, `/headlines/events` and `/headlines/stream`. Those endpoints exist only in tests.

## Test coverage

Spock specs in `reactor-http-client/src/test/groovy/io/micronaut/reactor/http/client/` cover CRUD, streaming, SSE, JSON body binding, retry and fallback, client close, server request context and trace propagation (`TraceInterceptorSpec.groovy`, using Brave tracing as a test dependency).
