---
title: Architecture
summary: Context, module structure, design decisions and directory layout of micronaut-reactor, a Gradle multi-module integration library between Micronaut and Project Reactor.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - reactor/build.gradle
  - reactor-http-client/build.gradle
  - reactor-bom/build.gradle.kts
---
# Architecture

## Context

micronaut-reactor is a library, not a service. It has no endpoints, storage or processes of its own. A Micronaut application adds it as a dependency so Reactor `Mono` and `Flux` can be used with Micronaut's type conversion, HTTP client and context propagation.

```mermaid
flowchart LR
    app["Micronaut application"] --> reactor["micronaut-reactor"]
    app --> rhc["micronaut-reactor-http-client"]
    rhc --> reactor
    rhc --> mhc["micronaut-http-client"]
    reactor --> rc["reactor-core"]
    reactor -.->|"optional"| mm["micrometer context-propagation"]
    reactor -.->|"optional"| rx["micronaut-rxjava3"]
    reactor --> core["micronaut-core PropagatedContext"]
```

## Modules

| Gradle project | Artifact | Role |
|---|---|---|
| `reactor` | `micronaut-reactor` | Converters, configuration, context propagation. See [reactor](components/reactor.md). |
| `reactor-http-client` | `micronaut-reactor-http-client` | Reactor-typed HTTP clients. See [reactor-http-client](components/reactor-http-client.md). |
| `reactor-bom` | `micronaut-reactor-bom` | BOM (`reactor-bom/build.gradle.kts`). |
| `tests:*`, `test-suite*` | not published | Propagation tests and documentation snippets in Java, Kotlin, Groovy and Python. |

The artifact names follow from `useStandardizedProjectNames = true` in `settings.gradle` and from the `projects.micronautReactor` accessor used in `reactor-http-client/build.gradle`. The group is `io.micronaut.reactor` and the version is 4.3.0 (`gradle.properties`).

## Design decisions

- **Optional integrations are `compileOnly` and guarded with `@Requires(classes=...)`.** This applies to RxJava 3, Micrometer context-propagation and Tracing. The core module therefore does not force them on applications.
- **The client wraps Micronaut's registry instead of reimplementing a client.** The `Bridged*` classes delegate to the client that Micronaut itself resolves, so configuration and load balancing stay consistent. The beans are `@Secondary`, so they do not override the default beans.
- **Two propagation strategies.** A scheduler hook is the fallback. Micrometer's `ContextRegistry` plus `Hooks.enableAutomaticContextPropagation()` is used when Micrometer is present. The second bean `@Replaces` the first.
- **GraalVM.** Both modules use the `micronaut-graal` annotation processor, and the converter registrar carries `@TypeHint`.

## Directory layout

| Path | Contents |
|---|---|
| `reactor/src/main/java` | `config`, `convert`, `instrument` packages |
| `reactor-http-client/src/main/java` | client interfaces, factories, and the `sse`, `proxy` and `websocket` subpackages |
| `buildSrc` | convention plugins `io.micronaut.build.internal.reactor-*` |
| `src/main/docs/guide` | Asciidoc user guide |
| `.github/workflows` | CI and release workflows |
