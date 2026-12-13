---
title: HTTP client (http-client-core, http-client, http-client-jdk, discovery-core)
summary: Declarative @Client interfaces and low-level HttpClient APIs, how service IDs resolve to URLs through LoadBalancer and DiscoveryClient, and the Netty and JDK client implementations.
order: 60
sources:
  - http-client-core/src/main/java/io/micronaut/http/client/annotation/Client.java
  - http-client-core/src/main/java/io/micronaut/http/client/interceptor/HttpClientIntroductionAdvice.java
  - http-client-core/src/main/java/io/micronaut/http/client/DefaultLoadBalancerResolver.java
  - http-client-core/src/main/java/io/micronaut/http/client/HttpClientConfiguration.java
  - http-client-core/src/main/java/io/micronaut/http/client/ServiceHttpClientConfiguration.java
  - http-client/build.gradle.kts
  - http-client/src/main/java/io/micronaut/http/client/netty
  - http-client-jdk/src/main/java/io/micronaut/http/client/jdk
  - discovery-core/src/main/java/io/micronaut/discovery
---

# HTTP client (http-client-core, http-client, http-client-jdk, discovery-core)

## Modules

| Module | Responsibility | Key types |
|---|---|---|
| `http-client-core` | Transport-neutral client API, declarative clients, configuration, load balancing, client filters | `HttpClient`, `BlockingHttpClient`, `StreamingHttpClient`, `ProxyHttpClient`, `RawHttpClient`, `@Client`, `HttpClientIntroductionAdvice`, `LoadBalancer`, `DefaultLoadBalancerResolver`, `HttpClientConfiguration` |
| `http-client` | Netty implementation, including HTTP/2, HTTP/3 (with `http-netty-http3`), forward proxies (`netty-handler-proxy`) and the WebSocket client | `DefaultHttpClient`, `NettyHttpClientFactory`, `ConnectionManager`, `Pool49`, `NettyAsyncWebSocketClient` |
| `http-client-jdk` | Implementation on `java.net.http.HttpClient` | `DefaultJdkHttpClient`, `JdkHttpClientFactory`, `JdkHttpClientConfiguration` |
| `discovery-core` | Service discovery abstractions that clients use to resolve service IDs | `DiscoveryClient`, `CompositeDiscoveryClient`, `ServiceInstance`, `ServiceInstanceList`, `StaticServiceInstanceList` |
| `function-client` | Client side of the `function` abstraction | not covered in depth |

## Declarative clients

An interface annotated `@Client` (`http-client-core/.../annotation/Client.java`) becomes an **introduction-advice bean**. The processor generates an introduction proxy (see [Annotation processing](annotation-processing.md)). At runtime, every abstract method is implemented by `HttpClientIntroductionAdvice`, which:

1. reads the HTTP method annotation, URI template and parameter bindings from the method's annotation metadata;
2. obtains a client for the `@Client` value or id through the client registry;
3. builds and sends the request, then converts the response to the declared return type (blocking, `Publisher`, `CompletableFuture`, Kotlin `suspend`, streaming).

`@Client` members (`Client.java:51-118`): `value` / `id` (service ID or absolute URL), `path`, `errorType` (default `JsonError`), `configuration`, `httpVersion` (default `HTTP_1_1`) and `plaintextMode`.

## How a client target is resolved

`DefaultLoadBalancerResolver` (`DefaultLoadBalancerResolver.java:65-72`) resolves a reference as follows:

```mermaid
flowchart TD
  ref["@Client value / id"]
  slash{"starts with / ?"}
  url{"contains / ?"}
  emb["LoadBalancer for the local EmbeddedServer"]
  fixed["LoadBalancer.fixed(uri)"]
  sil{"ServiceInstanceList bean<br/>for this service ID?"}
  staticLb["ServiceInstanceListLoadBalancerFactory<br/>round-robin over the static list"]
  disc["DiscoveryClientLoadBalancerFactory<br/>uses DiscoveryClient.getInstances(ID)"]

  ref --> slash
  slash -->|"yes"| emb
  slash -->|"no"| url
  url -->|"yes"| fixed
  url -->|"no"| sil
  sil -->|"yes"| staticLb
  sil -->|"no"| disc
```

Per-service configuration lives under `micronaut.http.services.<id>.*` (`ServiceHttpClientConfiguration.PREFIX`, `ServiceHttpClientConfiguration.java:53`): URLs, health checks, SSL and proxy SSL. Defaults for all clients live under `micronaut.http.client.*` (`DefaultHttpClientConfiguration.java:45`), including `pool`, `http2`, `ws.compression` and `outlier-detection`.

For a service ID, `createLoadBalancerForServiceID` (`DefaultLoadBalancerResolver.java:160-192`) then:

- adds outlier detection when the service enables it;
- wraps the balancer in a named `LoadBalancerStrategy` when `load-balancer-strategy` is set;
- starts periodic health checks of the instances when `health-check` is enabled.

The actual `DiscoveryClient` implementations (Consul, Eureka, Kubernetes, ...) are not in this repository. They come from other Micronaut projects, as the `cloud` section of `src/main/docs/guide/toc.yml` describes.

## Netty client internals

- **Connection management.** `ConnectionManager` owns the Netty bootstrap and connection setup. `Pool` implementations (`Pool49`, `Pool40`) handle "the concurrent aspects of pooling for `ConnectionManager`" (`Pool49.java:55`). Pool limits come from `HttpClientConfiguration.ConnectionPoolConfiguration` (prefix `pool`, `HttpClientConfiguration.java:1326`). This page does not cover when each pool variant is selected.
- **HTTP/2 flow control.** `HttpClientConfiguration.Http2ClientConfiguration.initialWindowSize` (`HttpClientConfiguration.java:1702-1847`) sets the stream receive window. Commit 1f5acb6c3d made it configurable and raised its default.
- **Streaming and timeouts.** `StreamWriter`, `StreamReadTimeoutHandler`, `RequestReadIdleTimeoutHandler` and `Http2PingSender` implement request streaming, read timeouts and keep-alive pings.
- **Customisation.** `NettyClientCustomizer` beans can adjust the channel pipeline.

## Low-level API styles

| Interface | Use |
|---|---|
| `HttpClient` | Reactive `Publisher`-based `exchange` / `retrieve` |
| `BlockingHttpClient` | `toBlocking()` view for tests and simple code |
| `StreamingHttpClient` | Streams of JSON elements or SSE events |
| `ProxyHttpClient` | Forward a server request to another server (gateway use) |
| `RawHttpClient` | Raw byte-level exchanges (guide section `rawClient`) |
| `AsyncHttpClient` and related `Async*` | `CompletableFuture`-based variants |

## Tests

`http-client-tck` is a published TCK. It runs against Netty (`test-suite-http-client-tck-netty`) and JDK (`test-suite-http-client-tck-jdk`). The Netty client also runs the Reactive Streams TCK for its publishers (`http-client/build.gradle.kts`, `reactive.streams.tck`).
