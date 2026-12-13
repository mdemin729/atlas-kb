---
title: Micronaut Reactor
summary: Micronaut integration library for Project Reactor - Flux/Mono type conversion, PropagatedContext propagation across Reactor threads, and Reactor-typed HTTP/SSE/WebSocket clients.
order: 0
sources:
  - README.md
  - gradle.properties
  - settings.gradle
  - src/main/docs/guide/quickStart.adoc
---

# Micronaut Reactor

micronaut-reactor (repository `micronaut-projects/micronaut-reactor`, version `4.3.0` at this commit) adds [Project Reactor](https://projectreactor.io/) support to Micronaut applications. It is a JVM library published to Maven Central under the group `io.micronaut.reactor`; it has no runtime of its own and is loaded into an application's `ApplicationContext`.

The core artifact `micronaut-reactor` registers type converters so the Micronaut conversion service can turn any `Publisher` or plain object into a `Flux` or `Mono` (and a `Mono` into an RxJava 3 `Maybe`), and installs Reactor hooks so Micronaut's thread-local `PropagatedContext` survives thread switches. It uses a Reactor schedule hook by default, or Reactor's automatic context propagation through Micrometer `context-propagation` when that library is on the classpath.

The `micronaut-reactor-http-client` artifact provides `ReactorHttpClient`, `ReactorStreamingHttpClient`, `ReactorSseClient`, `ReactorProxyHttpClient` and `ReactorWebSocketClient`. These are thin adaptors over the standard Micronaut clients that return `Mono`/`Flux`, are injectable like regular clients, and make declarative clients complete empty on HTTP 404. A `micronaut-reactor-bom` aligns versions.

**Main technologies:** Java, Gradle (Micronaut build plugins), Project Reactor (`reactor-bom` 2025.0.7), Micronaut core and HTTP client, optional Micrometer context-propagation and RxJava 3; tests in Spock/JUnit 5, with doc examples in Java, Kotlin, Groovy and Python.

```mermaid
flowchart LR
    app["Micronaut application"]
    subgraph lib["micronaut-reactor (this repo)"]
        core["micronaut-reactor"]
        client["micronaut-reactor-http-client"]
    end
    reactor["io.projectreactor:reactor-core"]
    mnclient["io.micronaut:micronaut-http-client"]
    micrometer["io.micrometer:context-propagation (optional)"]
    servers["Remote HTTP servers"]
    app --> core
    app --> client
    client --> core
    core --> reactor
    core -.-> micrometer
    client --> mnclient
    mnclient --> servers
```

## Pages

- [Architecture](architecture.md): Context and module view of micronaut-reactor, the two published library modules plus BOM, the bridge/adaptor design, and how directories map to Gradle projects.
- [Interfaces](interfaces.md): What micronaut-reactor publishes (Maven artifacts, Reactor client APIs, reactor.* config, converters) and what it consumes (reactor-core, micronaut-http-client, optional Micrometer and RxJava 3).
- [micronaut-reactor core module](components/reactor-core.md): The reactor module - Publisher-to-Flux/Mono converters, Mono-to-RxJava3 Maybe converter, Reactor schedule hook and Micrometer automatic context propagation, and reactor.* config.
- [Reactor HTTP client module](components/reactor-http-client.md): The reactor-http-client module - ReactorHttpClient, streaming, SSE, proxy and WebSocket client interfaces, their Bridged adaptors and @Secondary factories, and 404-to-empty handling.
- [Runtime flows](flows.md): Sequence diagrams for startup hook installation, PropagatedContext propagation across Reactor threads (schedule hook vs Micrometer), injecting a Reactor client, and declarative-client 404 handling.
- [Development, build and release](development.md): How to build and test micronaut-reactor with Gradle, what the convention plugins and test projects do, the multi-language doc snippets, and the GitHub Actions CI and release pipeline.
