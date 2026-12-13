---
title: Session core and store
summary: The Session interface, the SessionStore SPI, the Caffeine-backed InMemorySessionStore (expiry, eviction, events), ID generation and the session lifecycle events.
order: 30
sources:
  - session/src/main/java/io/micronaut/session/Session.java
  - session/src/main/java/io/micronaut/session/SessionStore.java
  - session/src/main/java/io/micronaut/session/InMemorySession.java
  - session/src/main/java/io/micronaut/session/InMemorySessionStore.java
  - session/src/main/java/io/micronaut/session/SessionConfiguration.java
  - session/src/main/java/io/micronaut/session/DefaultSessionIdGenerator.java
  - session/src/main/java/io/micronaut/session/event
---

# Session core and store

The package `io.micronaut.session` defines what a session is and how it is stored. It has no HTTP dependency; the HTTP layer ([HTTP session filter](http-session-filter.md)) builds on it.

## Public surface

| Type | Kind | Purpose |
|---|---|---|
| `Session` | interface | A session: ID, creation / last-access time, `maxInactiveInterval`, `isNew()`, `isModified()`, `isExpired()`; extends `MutableConvertibleValues<Object>` so attributes are `put`/`get`/`remove` with type conversion. |
| `SessionStore<S extends Session>` | SPI interface | `newSession()`, `findSession(id)`, `deleteSession(id)`, `save(session)`; all but `newSession` return `CompletableFuture`. |
| `InMemorySession` | class | Default `Session`, attributes in a `LinkedHashMap`. |
| `InMemorySessionStore` | `@Singleton @Primary` bean | Default store backed by a Caffeine `Cache<String, InMemorySession>`. |
| `SessionIdGenerator` | interface | `generateId()`. |
| `DefaultSessionIdGenerator` | `@Singleton @Primary` bean | `UUID.randomUUID().toString()`. |
| `SessionConfiguration` | `@ConfigurationProperties("micronaut.session")` | Base settings; see [Configuration](../configuration.md). |
| `SessionSettings` | constants | `PREFIX = "micronaut.session"`, `HTTP`, `HTTP_COOKIE_STRATEGY`, `HTTP_HEADER_STRATEGY`. |

## Session semantics

- **Expiry check** — `Session.isExpired()` (`Session.java:111`) returns true when `now - maxInactiveInterval >= lastAccessedTime`. A null or negative interval means "never expires".
- **New vs. modified** — `InMemorySession.isModified()` simply returns `isNew` (`InMemorySession.java:109`). For the in-memory store this is sufficient because the cache holds the same object instance that controllers mutate, so changes are visible without saving again. A custom store that serialises sessions must implement real dirty tracking in its own `Session` type; otherwise the filter will not save attribute changes on existing sessions (see [Flows](../flows.md)).
- **Last-access time** is not updated by attribute reads/writes; the in-memory store updates it whenever the cache entry is created, read or updated (the Caffeine `Expiry` callbacks in `InMemorySessionStore.java:150`).

## InMemorySessionStore internals

```mermaid
flowchart LR
    newSession["newSession()"] -->|"id from SessionIdGenerator,<br/>interval from config"| sess["InMemorySession (isNew=true)"]
    save["save(session)"] -->|"setNew(false), put if not same instance"| cache["Caffeine cache<br/>key = session id"]
    find["findSession(id)"] -->|"getIfPresent, drop if isExpired()"| cache
    delete["deleteSession(id)"] -->|"invalidate"| cache
    cache -->|"RemovalListener"| events["Session*Event publishers"]
```

### Cache construction (`newSessionCache`, `InMemorySessionStore.java:135`)

- `expireAfter(...)` with a custom `Expiry`: create, read and update all return the session's own `getMaxInactiveInterval()` in nanos, giving sliding expiration per session. Each callback also stamps `lastAccessedTime = now`.
- `maximumSize(maxActiveSessions)` when `micronaut.session.max-active-sessions` is set.
- When `micronaut.session.prompt-expiration` is true and the `TaskExecutors.SCHEDULED` executor is a `ScheduledExecutorService`, it is passed to Caffeine as its `Scheduler`, so expired entries are removed (and events fired) promptly instead of lazily on later cache activity.
- `newSessionCache` is `protected`, so a subclass can customise the cache.

### `save` behaviour (`InMemorySessionStore.java:103`)

1. Throws `IllegalArgumentException` for a null session.
2. Marks the session not new.
3. If the cache already holds *this exact instance*, does nothing more (the lookup already refreshed expiry).
4. Otherwise `put`s it; if there was no previous entry, publishes `SessionCreatedEvent`. If a *different* instance with the same ID existed, Caffeine reports `REPLACED`, which produces `SessionDestroyedEvent`.

### `findSession`
Returns empty if the entry is absent or `isExpired()` is true, even if Caffeine has not evicted it yet.

## Lifecycle events

Events live in `io.micronaut.session.event`; all extend `AbstractSessionEvent` (an `ApplicationEvent` whose `getSource()` is the `Session`).

```mermaid
classDiagram
    ApplicationEvent <|-- AbstractSessionEvent
    AbstractSessionEvent <|-- SessionCreatedEvent
    AbstractSessionEvent <|-- SessionDestroyedEvent
    SessionDestroyedEvent <|-- SessionDeletedEvent
    SessionDestroyedEvent <|-- SessionExpiredEvent
```

Mapping of Caffeine removal cause to event in the in-memory store (`InMemorySessionStore.java:175`):

| Trigger | Event published |
|---|---|
| First `save` of a session ID | `SessionCreatedEvent` |
| `deleteSession(id)` (`EXPLICIT`) | `SessionDeletedEvent` |
| Inactivity timeout (`EXPIRED`) or size eviction (`SIZE`) | `SessionExpiredEvent` |
| A different instance saved under an existing ID (`REPLACED`) | `SessionDestroyedEvent` |
| `COLLECTED` (GC of weak/soft values) | `IllegalStateException` — never expected since values are strongly held |

Listening for `SessionDestroyedEvent` therefore also receives deletions and expirations, because those types extend it. Both `ApplicationEventListener<SessionCreatedEvent>` beans and `@EventListener` methods receive events (`session/src/test/java/io/micronaut/session/SessionEventListenerRegistrationTest.java`).

Other `SessionStore` implementations are expected, but not forced, to publish the same events; this cannot be verified from this repository.

## Extending

- **Custom store**: provide a `SessionStore` bean (replacing or overriding the `@Primary` in-memory one, e.g. with `@Replaces(InMemorySessionStore.class)`). The filter, binders and WebSocket listener inject `SessionStore<Session>` and work unchanged.
- **Custom ID format**: provide a `SessionIdGenerator` bean replacing `DefaultSessionIdGenerator`.
