---
title: Interfaces
summary: Published Maven artifacts and public Java APIs of micronaut-reactor, and the libraries and Micronaut extension points it consumes.
order: 20
provides:
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
    note: Converters, reactor.* config, context propagation
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor-http-client"
    note: Reactor-typed Micronaut HTTP clients
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor-bom"
consumes:
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "io.projectreactor:reactor-bom"
  - kind: package
    name: "io.micronaut:micronaut-http-client"
  - kind: package
    name: "io.micrometer:context-propagation"
    note: Optional, compileOnly
  - kind: package
    name: "io.micronaut.rxjava3:micronaut-rxjava3"
    note: Optional, compileOnly
sources:
  - reactor/build.gradle
  - reactor-http-client/build.gradle
  - reactor-bom/build.gradle.kts
  - gradle.properties
---
# Interfaces

The repository has no network endpoints, topics or datastores. Its boundary is its Maven artifacts and Java APIs.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.reactor:micronaut-reactor` | Version 4.3.0. Exposes `reactor-core` as an `api` dependency. | `gradle.properties`, `reactor/build.gradle` |
| package | `io.micronaut.reactor:micronaut-reactor-http-client` | `ReactorHttpClient`, `ReactorStreamingHttpClient`, `ReactorSseClient`, `ReactorProxyHttpClient` and `ReactorWebSocketClient`. | `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/` |
| package | `io.micronaut.reactor:micronaut-reactor-bom` | BOM module. | `reactor-bom/build.gradle.kts` |
| other | configuration prefix `reactor` | `enable-automatic-context-propagation` and `enable-schedule-hook-context-propagation`. | `reactor/src/main/java/io/micronaut/reactor/config/ReactorConfiguration.java` |
| other | `TypeConverterRegistrar` for `Flux` and `Mono` | Conversions from `Publisher` and `Object`, and `Mono` to `Maybe`. | `reactor/src/main/java/io/micronaut/reactor/convert/` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.projectreactor:reactor-core` | `api` dependency. | `reactor/build.gradle` |
| package | `io.projectreactor:reactor-bom` | Platform import. | `reactor/build.gradle` |
| package | `io.micronaut:micronaut-http-client` | `api` dependency of the client module. | `reactor-http-client/build.gradle` |
| package | `io.micrometer:context-propagation` | Optional (`compileOnly`). Enables automatic propagation. | `reactor/build.gradle` |
| package | `io.micronaut.rxjava3:micronaut-rxjava3` | Optional (`compileOnly`). Enables the `Mono→Maybe` converter. | `reactor/build.gradle` |
| other | Micronaut core `PropagatedContext` and `StreamingHttpClientRegistry` / `SseClientRegistry` | Extension points implemented or wrapped by this library. | `ReactorInstrumentation.java`, `ReactorHttpClientFactory.java` |

Micronaut Tracing Brave is `compileOnly` in `reactor/build.gradle`, and its use in main code was not checked. It is therefore not listed as consumed.
