---
title: Runtime flows
summary: Sequence diagrams for a first request that creates a session, a follow-up request that reuses it, @SessionValue return storage, and session expiry with events.
order: 70
sources:
  - session/src/main/java/io/micronaut/session/http/HttpSessionFilter.java
  - session/src/main/java/io/micronaut/session/binder/SessionArgumentBinder.java
  - session/src/main/java/io/micronaut/session/InMemorySessionStore.java
  - session/src/main/java/io/micronaut/session/http/CookieHttpSessionStrategy.java
---

# Runtime flows

## 1. First request creates a session

A controller method takes a non-nullable `Session` (e.g. `addItem(Session session, String name)` in the guide example). The client sends no session ID.

```mermaid
sequenceDiagram
    participant client as HTTP client
    participant filter as HttpSessionFilter
    participant res as ID resolvers
    participant binder as SessionArgumentBinder
    participant ctrl as Controller
    participant store as InMemorySessionStore
    participant enc as ID encoders

    client->>filter: POST /shopping/cart/apple (no cookie)
    filter->>filter: set marker attribute
    filter->>res: resolveIds(request)
    res-->>filter: empty
    filter->>binder: route continues, bind Session
    binder->>store: newSession()
    store-->>binder: InMemorySession isNew=true
    binder->>binder: put micronaut.SESSION
    binder->>ctrl: invoke with session
    ctrl->>ctrl: session.put cart
    ctrl-->>filter: response
    filter->>store: save(session)
    store->>store: cache.put and publish SessionCreatedEvent
    store-->>filter: saved session
    filter->>enc: encodeId for each encoder
    enc-->>client: Set-Cookie SESSION and Authorization-Info header
```

Walkthrough: the request phase finds no ID, so no session is loaded. The binder creates the session lazily (`SessionArgumentBinder.java:76`). In the response phase the session `isNew()`, so it is saved — firing `SessionCreatedEvent` — and every active encoder writes the ID. With defaults both the Base64 cookie and the `Authorization-Info` header are sent.

## 2. Follow-up request reuses the session

```mermaid
sequenceDiagram
    participant client as HTTP client
    participant filter as HttpSessionFilter
    participant cookie as CookieHttpSessionStrategy
    participant store as InMemorySessionStore
    participant ctrl as Controller

    client->>filter: GET /shopping/cart with Cookie SESSION
    filter->>cookie: resolveIds(request)
    cookie->>cookie: Base64 decode cookie value
    cookie-->>filter: session id
    filter->>store: findSession(id)
    store->>store: getIfPresent refreshes expiry and lastAccessedTime
    store-->>filter: Optional session
    filter->>filter: put micronaut.SESSION
    filter->>ctrl: invoke, bind Session or @SessionValue
    ctrl-->>filter: response
    alt session isNew or isModified
        filter->>store: save(session)
    else unchanged
        filter->>filter: no save
    end
    filter-->>client: response with ID re-encoded
```

Walkthrough: for `InMemorySession`, `isModified()` equals `isNew()`, so an existing session is not saved again; attribute changes are already visible because the cached object was mutated in place. The ID is still re-encoded on the response (line 201), refreshing the cookie. If the cookie value is not valid Base64 the request fails with 400 before the controller runs. If the session was expired or evicted, `findSession` returns empty and the request behaves like flow 1.

## 3. Storing a return value with @SessionValue

```mermaid
sequenceDiagram
    participant client as HTTP client
    participant filter as HttpSessionFilter
    participant ctrl as Controller
    participant store as SessionStore

    client->>filter: GET /shopping/cart
    filter->>ctrl: invoke viewCart annotated SessionValue cart
    ctrl-->>filter: response body Cart
    filter->>filter: read SessionValue name from target method
    alt session in request
        filter->>filter: session.put cart, body
        opt isNew or isModified
            filter->>store: save(session)
        end
    else no session
        filter->>store: newSession()
        filter->>filter: put cart, body
        filter->>store: save(new session)
    end
    filter-->>client: body plus session ID
```

Walkthrough: this only happens for method-based routes with a non-empty response body. A `@SessionValue` on the method without a name causes an `InternalServerException`. Note that when the session already exists and is not new, a custom store whose `isModified()` does not detect the `put` would not persist the new value.

## 4. Expiry and events in the in-memory store

```mermaid
sequenceDiagram
    participant caffeine as Caffeine cache
    participant store as InMemorySessionStore
    participant pub as ApplicationEventPublisher
    participant app as Application listener

    Note over caffeine: maxInactiveInterval elapses since last access
    alt prompt-expiration with scheduled executor
        caffeine->>caffeine: scheduler triggers eviction
    else default
        caffeine->>caffeine: evicted lazily during later cache activity
    end
    caffeine->>store: RemovalListener cause EXPIRED
    store->>pub: publish SessionExpiredEvent
    pub->>app: onApplicationEvent
```

Walkthrough: removal causes map to events as `EXPLICIT` → `SessionDeletedEvent`, `EXPIRED`/`SIZE` → `SessionExpiredEvent`, `REPLACED` → `SessionDestroyedEvent`. Independently of eviction timing, `findSession` treats a session with `isExpired() == true` as absent. See [Session core and store](components/session-core.md#lifecycle-events).
