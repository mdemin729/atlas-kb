---
title: Micronaut Session
summary: Micronaut library that adds HTTP session support (cookie or header session IDs, pluggable SessionStore with a Caffeine in-memory default, @SessionValue binding, session events).
order: 0
sources:
  - README.md
  - gradle.properties
  - settings.gradle
  - session/build.gradle.kts
  - src/main/docs/guide/toc.yml
---

# Micronaut Session

`micronaut-session` (Maven `io.micronaut.session:micronaut-session`, version 5.2.0 at this revision) adds HTTP session support to Micronaut HTTP server applications. Adding the dependency is enough to get in-memory sessions: a server filter on `/**` resolves a session ID from a `SESSION` cookie or from the `Authorization-Info` / `X-Auth-Token` headers, loads the session from a `SessionStore`, and after the controller runs saves new or modified sessions and writes the ID back to the client.

Controllers consume sessions by declaring a `Session` parameter (which creates a session on demand), an `Optional<Session>`, or `@SessionValue` parameters; a method annotated `@SessionValue("name")` stores its return value in the session. Storage is a pluggable, asynchronous SPI. The default `InMemorySessionStore` uses a Caffeine cache with sliding per-session expiry, optional size limits and prompt expiration, and publishes `SessionCreatedEvent`, `SessionDeletedEvent`, `SessionExpiredEvent` and `SessionDestroyedEvent`. Other modules (the guide names Micronaut Redis) provide distributed stores.

Small integrations round it out: saving sessions after WebSocket events, resolving the request `Locale` from a session attribute, and a Netty access-log token for the session ID.

**Technologies:** Java, Micronaut 5 (core 5.2.3), Caffeine via micronaut-cache, Gradle with Micronaut build plugins, Spock and JUnit 5 tests, GraalVM native tests, AsciiDoc guide with Java/Groovy/Kotlin/Python examples.

## Context

```mermaid
flowchart LR
    client["HTTP client or browser"]
    subgraph host["Micronaut application"]
        server["HTTP server"]
        session["micronaut-session<br/>filter, binders, store"]
        app["Controllers and listeners"]
    end
    caffeine["Caffeine cache<br/>(in-process default)"]
    altstore["Other SessionStore<br/>e.g. Micronaut Redis"]
    client -->|"SESSION cookie or<br/>Authorization-Info header"| server
    server --> session
    session -->|"Session, @SessionValue,<br/>Session*Event"| app
    session --> caffeine
    altstore -.->|"implements SessionStore"| session
```

## Pages

- [Architecture](architecture.md) — C4-style view of micronaut-session — context, the Gradle modules, the package-level components inside the session module, design decisions and directory layout.
- [Interfaces](interfaces.md) — What micronaut-session publishes (Maven artifacts, Session/SessionStore SPI, session events, HTTP cookie/header contract, config) and what it consumes (Micronaut HTTP, Caffeine, optional server/WebSocket).
- [Session core and store](components/session-core.md) — The Session interface, the SessionStore SPI, the Caffeine-backed InMemorySessionStore (expiry, eviction, events), ID generation and the session lifecycle events.
- [HTTP session filter](components/http-session-filter.md) — How HttpSessionFilter loads, saves and encodes sessions, and how the cookie and header ID strategies resolve and write session IDs (Base64, prefix, cookie flags, 400 on bad IDs).
- [Binding and integrations](components/binding-and-integrations.md) — Controller argument binders for Session, Optional<Session> and @SessionValue, plus the WebSocket persistence listener, session-based locale resolver and Netty access-log element.
- [Configuration](configuration.md) — Every micronaut.session.* property (timeouts, max sessions, prompt expiration, filter toggle and path regex, cookie and header strategy settings) with defaults and the class that binds it.
- [Runtime flows](flows.md) — Sequence diagrams for a first request that creates a session, a follow-up request that reuses it, @SessionValue return storage, and session expiry with events.
- [Development](development.md) — How to build and test micronaut-session with Gradle, what each subproject tests (unit, docs examples incl. Python, GraalVM native), and the GitHub Actions CI, snapshot and release pipeline.
