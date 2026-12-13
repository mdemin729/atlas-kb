---
title: Architecture
summary: Context and module view of micronaut-reactor, the two published library modules plus BOM, the bridge/adaptor design, and how directories map to Gradle projects.
order: 10
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - reactor/build.gradle
  - reactor-http-client/build.gradle
  - reactor-bom/build.gradle.kts
  - buildSrc/src/main/groovy
---

# Architecture

micronaut-reactor is a **library**, not a service. It runs inside a Micronaut application's JVM process and contributes beans, type converters and Reactor hooks to the application context. There is nothing to deploy and nothing that listens on a network port on its own.

## Context view

```mermaid
flowchart LR
    app["Micronaut application<br/>(library consumer)"]
    subgraph repo["micronaut-reactor"]
        core["micronaut-reactor"]
        client["micronaut-reactor-http-client"]
        bom["micronaut-reactor-bom"]
    end
    reactor["Project Reactor<br/>io.projectreactor:reactor-core"]
    mncore["Micronaut core / inject<br/>(ConversionService, PropagatedContext)"]
    mnclient["Micronaut HTTP client<br/>io.micronaut:micronaut-http-client"]
    micrometer["Micrometer context-propagation<br/>(optional)"]
    rx3["RxJava 3 (optional)"]
    remote["Remote HTTP / SSE / WebSocket servers"]

    app -->|"depends on"| core
    app -->|"depends on"| client
    app -->|"imports platform"| bom
    core -->|"api"| reactor
    core -->|"registers converters, hooks"| mncore
    core -.->|"if on classpath"| micrometer
    core -.->|"if on classpath"| rx3
    client -->|"api"| core
    client -->|"wraps"| mnclient
    mnclient -->|"network I/O"| remote
```

The users of this repository are application developers who want to write Micronaut code with `Mono` / `Flux` instead of raw `org.reactivestreams.Publisher`. The library does not perform I/O itself; network traffic is done by the underlying Micronaut HTTP client, which `reactor-http-client` only adapts.

## Module (container) view

| Gradle project | Published artifact | Role | Depends on |
|---|---|---|---|
| `reactor` | `io.micronaut.reactor:micronaut-reactor` | Type converters (`Publisher`/`Object` → `Flux`/`Mono`, `Mono` → RxJava 3 `Maybe`), Reactor scheduler hook and Micrometer automatic context propagation for Micronaut `PropagatedContext`, `reactor.*` configuration. See [micronaut-reactor core module](components/reactor-core.md). | `reactor-core` (api, via `reactor-bom` platform); compile-only: `context-propagation`, RxJava 3, `micronaut-tracing-brave-http` |
| `reactor-http-client` | `io.micronaut.reactor:micronaut-reactor-http-client` | Reactor-typed variants of the Micronaut HTTP, streaming, SSE, proxy and WebSocket clients, their injection factories, and the 404-to-empty result transformer. See [Reactor HTTP client module](components/reactor-http-client.md). | `reactor` project (api), `micronaut-http-client` (api) |
| `reactor-bom` | `io.micronaut.reactor:micronaut-reactor-bom` | Bill of materials built with `io.micronaut.build.internal.bom`; also aligns `io.projectreactor:reactor-bom` (`reactor-bom/build.gradle.kts`). | — |
| `tests:micrometer-propagation`, `tests:simple-propagation` | not published | Spock integration tests for context propagation with and without Micrometer on the classpath. | `reactor` |
| `test-suite`, `test-suite-kotlin`, `test-suite-groovy`, `test-suite-python` | not published | The same documentation example (`HeadlineClient`) in four languages; these back the `snippet::` macros of the guide. | `reactor`, `reactor-http-client` |

Artifact ids come from `useStandardizedProjectNames = true` in `settings.gradle`, which prefixes project names with `micronaut-`; the group is `projectGroup=io.micronaut.reactor` in `gradle.properties`. The guide's quick start (`src/main/docs/guide/quickStart.adoc`) confirms `micronaut-reactor` and `micronaut-reactor-http-client`.

```mermaid
flowchart TD
    subgraph httpclient["reactor-http-client"]
        ifaces["ReactorHttpClient<br/>ReactorStreamingHttpClient<br/>ReactorSseClient<br/>ReactorProxyHttpClient<br/>ReactorWebSocketClient"]
        bridges["Bridged* adaptors"]
        factories["Reactor*ClientFactory beans"]
        transformer["ReactorReactiveClientResultTransformer"]
    end
    subgraph reactormod["reactor"]
        conv["ReactorConverterRegistrar<br/>ReactorToRxJava3ConverterRegistrar"]
        instr["ReactorInstrumentation<br/>ReactorAutomaticContextPropagation"]
        cfg["ReactorConfiguration (reactor.*)"]
    end
    registries["Micronaut client registries<br/>StreamingHttpClientRegistry, SseClientRegistry,<br/>ProxyHttpClientRegistry, WebSocketClientRegistry"]
    factories -->|"resolve client from"| registries
    factories -->|"wrap in"| bridges
    bridges -->|"implement"| ifaces
    instr -->|"reads"| cfg
    httpclient -->|"api dependency"| reactormod
```

## Key design decisions

### Bridge (adaptor) over the Micronaut client instead of a new client

Every Reactor client interface extends the corresponding Micronaut interface and only narrows return types (`Publisher` → `Mono`/`Flux`). A package-private `Bridged*` class delegates every call to the real Micronaut client and wraps the result with `Mono.from(...)` / `Flux.from(...)` (e.g. `reactor-http-client/src/main/java/io/micronaut/reactor/http/client/BridgedReactorHttpClient.java`). This keeps all transport behaviour, configuration and load balancing in micronaut-http-client; this repository adds only typing. Because of that, creating or injecting a Reactor client always means first resolving a regular Micronaut client.

### `@Secondary` factory beans

The injection factories mark their beans `@Secondary` (`ReactorHttpClientFactory.java`, `ReactorSseClientFactory.java`, etc.), so an application can provide its own primary bean of the same type without a conflict.

### `Mono` for single responses

Since 3.0.0, `exchange`/`retrieve` return `Mono<HttpResponse<O>>` rather than `Flux` because a request has exactly one response (`src/main/docs/guide/breaks.adoc`).

### Optional integrations decided at runtime by classpath

RxJava 3, Micrometer `context-propagation` and Brave tracing are `compileOnly` in `reactor/build.gradle`. Beans that need them are guarded with `@Requires(classes = ...)`, so the library works without them and lights up when an application adds them. `ReactorAutomaticContextPropagation` `@Replaces` `ReactorInstrumentation` when Micrometer is present (see [Flows](flows.md)). No source in `reactor/src/main` references Brave; why `micronaut-tracing-brave-http` is a compile-only dependency was not determined from the repository.

### Eager initialisation

Both instrumentation beans are `@Context` scoped so the Reactor global hooks are installed at application start, before any reactive pipeline runs, and removed in `@PreDestroy`.

## Directory layout

| Path | Contents |
|---|---|
| `reactor/` | Core module sources (`io.micronaut.reactor.config`, `.convert`, `.instrument`) and the `META-INF/services/io.micronaut.core.convert.TypeConverterRegistrar` entry |
| `reactor-http-client/` | Client module sources (`io.micronaut.reactor.http.client` and sub-packages `proxy`, `sse`, `websocket`) and Spock specs |
| `reactor-bom/` | BOM project |
| `tests/` | Context propagation integration tests |
| `test-suite*/` | Multi-language documentation examples |
| `src/main/docs/guide/` | Asciidoc user guide (`toc.yml`) |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.reactor-base`, `-module`, `-docs`, `-test-suite` |
| `gradle/libs.versions.toml` | Version catalog (Reactor BOM, Micrometer context-propagation, Micronaut BOMs) |
| `.github/workflows/` | CI, release, snapshot, GraalVM and Python workflows (synced from the Micronaut project template) |

## Version note

`gradle.properties` declares `projectVersion=4.3.0`, yet the version catalog pins Micronaut core `5.2.4`, test suites target Java 25, and `breaks.adoc` documents a "5.0.0" break (RxJava 2 removed). Which Micronaut major this release line formally targets is not stated anywhere else in the repository; treat the catalog as authoritative for what it builds against.
