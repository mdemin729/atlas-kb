---
title: HTTP client
summary: The declarative and programmatic HTTP client split across http-client-core, the Netty implementation (http-client) and the JDK implementation (http-client-jdk).
order: 50
sources:
  - http-client/build.gradle.kts
  - http-client-core/src/main/java/io/micronaut/http/client/DefaultHttpClientConfiguration.java
  - http-client/src/main/java/io/micronaut/http/client/netty/DefaultHttpClient.java
  - http-client-jdk/src/main/java/io/micronaut/http/client/jdk/DefaultJdkHttpClient.java
---

# HTTP client

| Module | Contents |
|---|---|
| `http-client-core` | Contracts and shared logic: client configuration (`DefaultHttpClientConfiguration`), filter resolution (`DefaultHttpClientFilterResolver`), binder registry, async wrappers (`DefaultAsyncHttpClient`), client versioning configuration, declarative-client interceptors (`io.micronaut.http.client.interceptor`) |
| `http-client` | Netty implementation: `io.micronaut.http.client.netty.DefaultHttpClient`, `DefaultNettyHttpClientRegistry`. Depends (`api`) on `context`, `http-client-core`, `websocket`, `http-netty` (`http-client/build.gradle.kts:15-18`) |
| `http-client-jdk` | Alternative implementation on `java.net.http`: `DefaultJdkHttpClient`, `DefaultJdkHttpClientRegistry` |
| `http-client-tck` | Shared tests; run by `test-suite-http-client-tck-netty` and `test-suite-http-client-tck-jdk` |

The declarative `@Client` interface style is built on AOP introductions (see [runtime-context](runtime-context.md)); clients may resolve service ids through `discovery-core` and be wrapped by `retry`. A recent change made the HTTP/2 client receive window configurable with a raised default (commit `1f5acb6c3d`).
