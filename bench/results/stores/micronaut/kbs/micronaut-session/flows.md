---
title: Runtime flows
summary: Sequence diagrams for a request that creates a session and for a later request that resumes it, plus the expiry path.
order: 40
sources:
  - session/src/main/java/io/micronaut/session/http/HttpSessionFilter.java
  - session/src/main/java/io/micronaut/session/binder/SessionArgumentBinder.java
  - session/src/main/java/io/micronaut/session/InMemorySessionStore.java
---
# Runtime flows

## First request that creates a session

```mermaid
sequenceDiagram
    participant c as Client
    participant f as HttpSessionFilter
    participant b as SessionArgumentBinder
    participant ctl as Controller
    participant s as SessionStore
    participant e as CookieHttpSessionStrategy
    c->>f: request without cookie
    f->>f: no id resolved, request attribute set
    f->>b: bind Session argument
    b->>s: newSession()
    b->>ctl: new Session, put in micronaut.SESSION
    ctl->>ctl: session.put(attr, value)
    ctl->>f: response
    f->>s: save(session) because isNew
    s-->>f: saved session
    f->>e: encodeId
    e-->>c: Set-Cookie SESSION=base64 id
```

The binder only creates a session if the filter ran, and only for non-nullable parameters. Without a `Session` parameter or `@SessionValue` on the route, no session is created.

## Subsequent request

1. The filter asks each resolver for ids. The cookie strategy decodes the Base64 value. The first id found is used.
2. `SessionStore.findSession(id)` returns the session unless it has expired. The session is stored under `micronaut.SESSION`.
3. After the controller runs, the filter saves only when `isNew()` or `isModified()` is true. In every case it re-encodes the id on the response.

## Expiry

Each cache read, update or create resets the timer. When the entry expires or exceeds `max-active-sessions`, the removal listener publishes `SessionExpiredEvent`. With `prompt-expiration` this happens on the scheduled executor. Without it, it happens during Caffeine maintenance or on a later access. A client that sends an expired id gets no session. Whether a fresh cookie is then issued depends on the controller creating one.
