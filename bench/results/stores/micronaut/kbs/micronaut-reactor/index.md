---
title: micronaut-reactor
summary: Micronaut library that integrates Project Reactor, providing Mono/Flux converters, Reactor-typed HTTP clients and Reactor context propagation.
order: 0
sources:
  - settings.gradle
  - gradle.properties
---
# micronaut-reactor

micronaut-reactor (version 4.3.0, group `io.micronaut.reactor`) connects Micronaut applications to Project Reactor. It is a Java library with no runtime service of its own.

It has two published modules. `micronaut-reactor` registers type converters, defines the `reactor.*` configuration, and installs the hooks that carry Micronaut's `PropagatedContext` across Reactor threads. `micronaut-reactor-http-client` offers Micronaut HTTP, streaming, SSE, proxy and WebSocket clients whose methods return `Mono` and `Flux`. A BOM module is also published.

Main technologies: Java, Gradle (Micronaut build plugins), Reactor Core, Micrometer context-propagation (optional), RxJava 3 (optional), and Spock, Kotlin and Groovy tests.

```mermaid
flowchart LR
    app["Micronaut app"] --> rhc["reactor-http-client"]
    rhc --> r["reactor"]
    r --> rc["reactor-core"]
    rhc --> mhc["micronaut-http-client"]
```

## Pages

- [Architecture](architecture.md): context, modules, design decisions and directory layout.
- [Interfaces](interfaces.md): published artifacts, configuration prefix, and consumed libraries.
- [reactor module](components/reactor.md): converters, `reactor.*` config, and context-propagation beans.
- [reactor-http-client module](components/reactor-http-client.md): Reactor-typed clients, bridge factories, and 404 handling.
- [Development](development.md): build layout, tests, docs and CI.
