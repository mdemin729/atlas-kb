---
title: Interfaces
summary: What micronaut-reactor publishes (Maven artifacts, Reactor client APIs, reactor.* config, converters) and what it consumes (reactor-core, micronaut-http-client, optional Micrometer and RxJava 3).
order: 20
sources:
  - gradle.properties
  - settings.gradle
  - gradle/libs.versions.toml
  - reactor/build.gradle
  - reactor-http-client/build.gradle
  - reactor-bom/build.gradle.kts
  - reactor/src/main/java/io/micronaut/reactor/config/ReactorConfiguration.java
  - reactor/src/main/resources/META-INF/services/io.micronaut.core.convert.TypeConverterRegistrar
  - reactor-http-client/src/main/java/io/micronaut/reactor/http/client
provides:
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
    note: Reactor converters and PropagatedContext propagation for Micronaut
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor-http-client"
    note: Reactor-typed HTTP, streaming, SSE, proxy and WebSocket clients
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor-bom"
    note: BOM aligning the module artifacts and io.projectreactor:reactor-bom
consumes:
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "io.projectreactor:reactor-bom"
    note: imported as an api platform for version alignment
  - kind: package
    name: "io.micronaut:micronaut-http-client"
    note: api dependency of micronaut-reactor-http-client
  - kind: package
    name: "io.micronaut:micronaut-inject"
    note: bean annotations and context; supplied by the Micronaut build conventions/transitively
  - kind: package
    name: "io.micronaut:micronaut-core"
    note: ConversionService, PropagatedContext, ReactorPropagation
  - kind: package
    name: "io.micronaut:micronaut-websocket"
    note: WebSocketClient and WebSocketClientRegistry, reached transitively
  - kind: package
    name: "io.micrometer:context-propagation"
    note: optional at run time; enables automatic context propagation
  - kind: package
    name: "io.reactivex.rxjava3:rxjava"
    note: optional at run time; enables the Mono-to-Maybe converter
---

# Interfaces

micronaut-reactor is a JVM library. It provides no network endpoints, topics or data stores; everything that crosses the repository boundary is a Maven artifact, a Java API, a configuration key or an extension point registered with Micronaut.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.reactor:micronaut-reactor` | Core module, version `4.3.0` at this commit | `gradle.properties`, `settings.gradle` (`useStandardizedProjectNames`), `src/main/docs/guide/quickStart.adoc` |
| package | `io.micronaut.reactor:micronaut-reactor-http-client` | HTTP client module | `reactor-http-client/build.gradle`, `quickStart.adoc` |
| package | `io.micronaut.reactor:micronaut-reactor-bom` | BOM; authorises `org.reactivestreams` inside `io.projectreactor:reactor-bom` | `reactor-bom/build.gradle.kts` |
| Java API | `io.micronaut.reactor.http.client.ReactorHttpClient` | `HttpClient` returning `Mono`; injectable; `create(URL[, HttpClientConfiguration])` | `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/ReactorHttpClient.java` |
| Java API | `io.micronaut.reactor.http.client.ReactorStreamingHttpClient` | `StreamingHttpClient` returning `Flux` for `dataStream`/`exchangeStream`/`jsonStream`; injectable | `ReactorStreamingHttpClient.java`, `ReactorHttpClientFactory.java` |
| Java API | `io.micronaut.reactor.http.client.ReactorSseClient` | `SseClient` returning `Flux<Event<B>>`; injectable | `ReactorSseClient.java`, `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/sse/ReactorSseClientFactory.java` |
| Java API | `io.micronaut.reactor.http.client.proxy.ReactorProxyHttpClient` | `ProxyHttpClient` returning `Flux<MutableHttpResponse<?>>`; injectable | `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/proxy/ReactorProxyHttpClient.java`, `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/proxy/ReactorProxyHttpClientFactory.java` |
| Java API | `io.micronaut.reactor.http.client.websocket.ReactorWebSocketClient` | `WebSocketClient` returning `Flux<T>` from `connect`; injectable | `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/websocket/ReactorWebSocketClient.java`, `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/websocket/ReactorWebSocketClientFactory.java` |
| Java API | `io.micronaut.reactor.http.client.sse.BridgedReactorSseClient` | Public but `@Internal` bridge class | `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/sse/BridgedReactorSseClient.java` |
| Java API | Factory classes `ReactorHttpClientFactory`, `ReactorSseClientFactory`, `ReactorProxyHttpClientFactory`, `ReactorWebSocketClientFactory` | Public `@Factory` classes producing `@Secondary` beans | files under `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/` |
| Extension | `io.micronaut.core.convert.TypeConverterRegistrar` → `ReactorConverterRegistrar` | `Publisher`/`Object` → `Flux`/`Mono` converters via `ServiceLoader` | `reactor/src/main/resources/META-INF/services/io.micronaut.core.convert.TypeConverterRegistrar` |
| Extension | `ReactorToRxJava3ConverterRegistrar` bean | `Mono` → `io.reactivex.rxjava3.core.Maybe` when RxJava 3 present | `reactor/src/main/java/io/micronaut/reactor/convert/ReactorToRxJava3ConverterRegistrar.java` |
| Extension | `ReactiveClientResultTransformer` → `ReactorReactiveClientResultTransformer` | 404 → empty `Mono`/`Flux` for declarative clients | `ReactorReactiveClientResultTransformer.java` |
| Extension | Reactor global hooks | `Schedulers.onScheduleHook("MICRONAUT_CONTEXT_PROPAGATION", ...)`, `Hooks.enableAutomaticContextPropagation()`, Micrometer `ThreadLocalAccessor` keyed `ReactorPropagation.PROPAGATED_CONTEXT_REACTOR_CONTEXT_VIEW_KEY` | `reactor/src/main/java/io/micronaut/reactor/instrument/` |
| Configuration | `reactor.enable-automatic-context-propagation` | Boolean, default `true` (only with Micrometer present) | `reactor/src/main/java/io/micronaut/reactor/config/ReactorConfiguration.java` |
| Configuration | `reactor.enable-schedule-hook-context-propagation` | Boolean, default `true` without Micrometer, `false` with it | `ReactorConfiguration.java`, `ReactorInstrumentation.java:45`, `ReactorAutomaticContextPropagation.java:54` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.projectreactor:reactor-core` | `api` dependency; version from Reactor BOM `2025.0.7` | `reactor/build.gradle`, `gradle/libs.versions.toml` |
| package | `io.projectreactor:reactor-bom` | `api platform` | `reactor/build.gradle` |
| package | `io.micronaut:micronaut-http-client` | `api` dependency of the client module; provides `HttpClient`, `StreamingHttpClient`, `SseClient`, `ProxyHttpClient`, the client registries, `ReactiveClientResultTransformer` | `reactor-http-client/build.gradle` |
| package | `io.micronaut:micronaut-inject` | `@Factory`, `@Context`, `@Requires`, `@Replaces`, `@ConfigurationProperties`, `BeanContext`; not declared explicitly in module build files (comes from the Micronaut module conventions or transitively) | imports in `reactor/src/main/java/...`; `buildSrc/.../reactor-module.gradle` |
| package | `io.micronaut:micronaut-core` | `MutableConversionService`, `TypeConverterRegistrar`, `PropagatedContext`, `ReactorPropagation` | imports in `ReactorConverterRegistrar.java`, `ReactorAutomaticContextPropagation.java` |
| package | `io.micronaut:micronaut-websocket` | `io.micronaut.websocket.WebSocketClient`, `WebSocketClientRegistry`; reached transitively, not declared | imports in `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/websocket/ReactorWebSocketClient.java` |
| package | `io.micrometer:context-propagation` | `compileOnly`; optional at run time, version `1.2.1` in catalog | `reactor/build.gradle`, `gradle/libs.versions.toml` |
| package | `io.reactivex.rxjava3:rxjava` | `compileOnly` (catalog alias `mnRxjava3.rxjava3`); optional at run time | `reactor/build.gradle`, `breaks.adoc` |
| package | `io.micronaut.tracing:micronaut-tracing-brave-http` | `compileOnly`, not referenced by any main source | `reactor/build.gradle` |
| package (build) | `io.micronaut:micronaut-graal` | annotation processor for native-image metadata (`@TypeHint`) | `reactor/build.gradle`, `reactor-http-client/build.gradle` |
| service | Remote HTTP / SSE / WebSocket servers | Whatever the application points its clients at; addressed via the Micronaut client configuration, not by this repository | — |

No configuration secrets are required by the library itself. CI/release secrets are listed in [Development](development.md).
