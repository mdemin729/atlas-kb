---
title: reactor-http-client module
summary: Micronaut HTTP, streaming, SSE, proxy and WebSocket client interfaces that return Reactor Mono/Flux, plus the bean factories and 404-to-empty transformer.
order: 40
sources:
  - reactor-http-client/build.gradle
  - reactor-http-client/src/main/java/io/micronaut/reactor/http/client/ReactorHttpClientFactory.java
  - reactor-http-client/src/main/java/io/micronaut/reactor/http/client/ReactorHttpClient.java
  - reactor-http-client/src/main/java/io/micronaut/reactor/http/client/ReactorReactiveClientResultTransformer.java
  - reactor-http-client/src/main/java/io/micronaut/reactor/http/client/sse/ReactorSseClientFactory.java
---
# reactor-http-client module

Published as `io.micronaut.reactor:micronaut-reactor-http-client`. It has `api` dependencies on the `reactor` module and `io.micronaut:micronaut-http-client`. The package is `io.micronaut.reactor.http.client`.

## Public interfaces and bridges

| Interface | Bridge implementation | Factory |
|---|---|---|
| `ReactorHttpClient` | `BridgedReactorHttpClient` | none seen in `ReactorHttpClientFactory`; presumably created by `BridgedReactorStreamingHttpClient` or the client registry |
| `ReactorStreamingHttpClient` | `BridgedReactorStreamingHttpClient` | `ReactorHttpClientFactory` |
| `ReactorSseClient` | `BridgedReactorSseClient` (`sse`) | `ReactorSseClientFactory` |
| `ReactorProxyHttpClient` | `BridgedReactorProxyHttpClient` (`proxy`) | `ReactorProxyHttpClientFactory` |
| `ReactorWebSocketClient` | `BridgedReactorWebSocketClient` (`websocket`) | `ReactorWebSocketClientFactory` |

`ReactorHttpClient` extends Micronaut's `HttpClient`. Its default methods wrap the parent's `Publisher` results with `Mono.from(...)`, and `exchange(request, bodyType, errorType)` is left abstract (`ReactorHttpClient.java:36-75`).

## How injection works

Each factory is a `@Factory` that takes a Micronaut registry (`StreamingHttpClientRegistry`, `SseClientRegistry`, and so on). It exposes a `@Bean @Secondary` method that takes the `InjectionPoint`, an optional `LoadBalancer` and an optional `HttpClientConfiguration`. The method asks the registry for the underlying client and wraps it in a `Bridged*` class (`ReactorHttpClientFactory.java:59-66`). This means `@Client("...")` injection points typed with a Reactor interface reuse the standard client machinery and configuration.

## 404 handling

`ReactorReactiveClientResultTransformer` is an `@Indexed(ReactiveClientResultTransformer.class)` singleton, active when `Mono` is on the classpath. For declarative `@Client` methods returning `Mono` or `Flux`, it turns an `HttpClientResponseException` with status `NOT_FOUND` into an empty `Mono` or `Flux`. Other errors pass through.

## Tests

Spock specs in `reactor-http-client/src/test/groovy` cover GET, CRUD, SSE, streaming, retry, fallback, client closing, `ServerRequestContext` and trace interceptors. They use the Netty server, Serde Jackson, Brave tracing and `micronaut-retry` as test dependencies.
