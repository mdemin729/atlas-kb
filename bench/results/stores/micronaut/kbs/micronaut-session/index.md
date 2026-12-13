---
title: micronaut-session overview
summary: Micronaut library that adds HTTP sessions (cookie or header session ids, in-memory Caffeine store, pluggable stores, events) to Micronaut HTTP servers.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---
# micronaut-session

`micronaut-session` (version 5.2.0, group `io.micronaut.session`) gives Micronaut HTTP server applications server-side sessions. A server filter, `HttpSessionFilter`, resolves a session id from a cookie or headers and loads the session from a `SessionStore`. It exposes the session to controllers and writes the id back on the response.

Controllers can take a `Session` parameter, or use `@SessionValue` to bind a session attribute or to store a return value. The default store, `InMemorySessionStore`, uses Caffeine with inactivity-based expiry and publishes lifecycle events. The store is an interface, so other modules can replace it. The guide describes Micronaut Redis as one such module.

It is a Java library built with Gradle. It sits on top of Micronaut HTTP and is meant to be used together with the Micronaut HTTP server. The repository also holds a BOM, GraalVM native tests and multi-language docs examples.

```mermaid
flowchart LR
    client["Client"] --> app["Micronaut app + micronaut-session"]
    app --> mem["InMemorySessionStore (Caffeine)"]
    app -.-> redis["Redis store (micronaut-redis)"]
```

## Pages

- [Architecture](architecture.md): context, modules, packages, design decisions.
- [Interfaces](interfaces.md): published artifacts, extension points, events, and consumed dependencies.
- [HTTP session filter and id strategies](components/http-session-filter.md): request and response handling, cookie and header strategies, binders, config keys.
- [Session store and events](components/session-store.md): the `SessionStore` contract, the in-memory implementation, expiry, events, WebSocket saving.
- [Runtime flows](flows.md): sequence diagrams for creating, resuming and expiring sessions.
- [Development](development.md): Gradle build, tests, CI workflows and docs.
