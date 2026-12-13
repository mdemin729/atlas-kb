---
title: Architecture
summary: Context, module structure, key design decisions and directory layout of micronaut-session, the HTTP session library for Micronaut.
order: 10
sources:
  - settings.gradle
  - session/build.gradle.kts
  - session/src/main/java/io/micronaut/session/http/HttpSessionFilter.java
  - session/src/main/java/io/micronaut/session/InMemorySessionStore.java
---
# Architecture

## Context

`micronaut-session` is a library, not a deployable service. It is added to a Micronaut HTTP server application and adds server-side sessions. Session ids travel between the client and the server in a cookie or in HTTP headers. Session data lives in a `SessionStore`. The default store is in memory. Other stores, such as Redis, come from other Micronaut modules.

```mermaid
flowchart LR
    client["HTTP client / browser"]
    subgraph app["Micronaut application"]
        http["micronaut-http-server (Netty)"]
        sess["micronaut-session"]
        cache["Caffeine (via micronaut-cache-caffeine)"]
    end
    redis["micronaut-redis (external module, optional)"]
    client -->|"Cookie SESSION or header"| http
    http --> sess
    sess --> cache
    sess -.->|"alternative SessionStore"| redis
```

## Modules

`settings.gradle` includes these projects (root project `session-parent`):

| Project | Role |
|---|---|
| `session` | The only published library. Source in `session/src/main/java/io/micronaut/session`. |
| `session-bom` | Bill of materials for the module. `session-bom/build.gradle` |
| `test-suite-graal` | GraalVM native-image tests, using a `HomeController`. |
| `docs-examples:example-{java,groovy,kotlin,python}` | Code snippets included in the Asciidoc guide. Not published. |
| `buildSrc` | Convention plugins `io.micronaut.build.internal.session-*`. |

## Packages inside `session`

```mermaid
flowchart TD
    filter["http.HttpSessionFilter"]
    strat["http.CookieHttpSessionStrategy / HeadersHttpSessionIdStrategy"]
    store["SessionStore / InMemorySessionStore"]
    binder["binder.* argument binders"]
    events["event.* Session events"]
    ws["websocket.SessionWebSocketEventListener"]
    filter --> strat
    filter --> store
    binder --> store
    binder --> filter
    store --> events
    ws --> store
```

| Package | Contents |
|---|---|
| `io.micronaut.session` | `Session`, `SessionStore`, `SessionIdGenerator`, `InMemorySession`, `InMemorySessionStore`, `SessionConfiguration`, `SessionSettings` |
| `io.micronaut.session.http` | `HttpSessionFilter`, id strategies, `HttpSessionConfiguration`, `SessionForRequest`, `SessionLocaleResolver`, access-log `SessionLogElement` |
| `io.micronaut.session.binder` | Controller argument binders for `Session`, `Optional<Session>`, and `@SessionValue` |
| `io.micronaut.session.annotation` | `@SessionValue` |
| `io.micronaut.session.event` | `SessionCreatedEvent`, `SessionDeletedEvent`, `SessionExpiredEvent`, `SessionDestroyedEvent` |
| `io.micronaut.session.websocket` | `SessionWebSocketEventListener` |

See [Session store and events](components/session-store.md) and [HTTP session filter and id strategies](components/http-session-filter.md).

## Design decisions

- **Optional dependencies.** `micronaut-http-server`, `-netty` and `micronaut-websocket` are `compileOnly` in `session/build.gradle.kts`. Beans that need them use `@Requires(classes = ...)`, for example `SessionArgumentBinder` and `SessionWebSocketEventListener`. The module therefore loads without them.
- **Store abstraction is asynchronous.** `SessionStore` returns `CompletableFuture`. This lets remote stores such as Redis fit. The in-memory store returns completed futures.
- **Strategies are pluggable beans.** The filter takes arrays of `HttpSessionIdResolver` and `HttpSessionIdEncoder` beans. Cookie and header strategies are switched by `micronaut.session.http.cookie` and `micronaut.session.http.header`. They are active unless the property is `false`.
- **Request attribute hand-off.** The filter stores the session in the request attribute `micronaut.SESSION` (`HttpSessionFilter.SESSION_ATTRIBUTE`). Binders, `SessionForRequest`, `SessionLocaleResolver` and `SessionLogElement` all read it from there.
- **`InMemorySessionStore` is `@Primary`.** A store from another module needs to take precedence by other means. The repository does not show how. Redis behaviour is documented in the Micronaut Redis module, not here.
- **Native image friendly.** A `test-suite-graal` project and `graalvm-*.yml` workflows exist. The `LogElementBuilder` is registered through `META-INF/services`.

## Key dependencies

`api`: `micronaut-http`. `implementation`: `micronaut-cache-caffeine`, `reactor`. Details are in [Interfaces](interfaces.md).
