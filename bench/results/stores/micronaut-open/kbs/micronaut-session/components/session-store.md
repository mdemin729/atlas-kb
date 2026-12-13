---
title: Session store and events
summary: The SessionStore contract, the Caffeine-backed InMemorySessionStore, expiry semantics, session lifecycle events, and WebSocket persistence.
order: 30
sources:
  - session/src/main/java/io/micronaut/session/SessionStore.java
  - session/src/main/java/io/micronaut/session/InMemorySessionStore.java
  - session/src/main/java/io/micronaut/session/Session.java
  - session/src/main/java/io/micronaut/session/SessionConfiguration.java
  - session/src/main/java/io/micronaut/session/websocket/SessionWebSocketEventListener.java
---
# Session store and events

## Contract

`Session` extends `MutableConvertibleValues<Object>`, so attributes are read and written with the usual Micronaut conversion API. It adds `getId`, `getCreationTime`, `getLastAccessedTime`, `getMaxInactiveInterval`, `isNew`, `isModified` and `isExpired`. A session is expired once `now - maxInactiveInterval >= lastAccessedTime`. A negative interval means it never expires.

`SessionStore<S extends Session>` has four methods: `newSession()`, `findSession(id)`, `deleteSession(id)` and `save(session)`. The last three return `CompletableFuture`. A custom store is a bean implementing this interface.

## `InMemorySessionStore`

`@Singleton @Primary`, in `session/src/main/java/io/micronaut/session/InMemorySessionStore.java`. It keeps a Caffeine `Cache<String, InMemorySession>`.

- Ids come from `SessionIdGenerator`. The implementation is `DefaultSessionIdGenerator`.
- Every create, update and read resets the entry's expiry to the session's `maxInactiveInterval` and sets `lastAccessedTime` to now.
- `findSession` returns empty for expired sessions even if Caffeine has not yet evicted them.
- Eviction is lazy unless `micronaut.session.prompt-expiration=true`. In that case the `TaskExecutors.SCHEDULED` executor is used as the Caffeine `Scheduler`, if it is a `ScheduledExecutorService`.
- `max-active-sessions` becomes the Caffeine `maximumSize`.
- `save` sets `isNew` to false. It publishes `SessionCreatedEvent` only when no session with that id existed.

## Events

Events are published through `ApplicationEventPublisher` from the cache removal listener:

| Removal cause | Event |
|---|---|
| `REPLACED` | `SessionDestroyedEvent` |
| `SIZE`, `EXPIRED` | `SessionExpiredEvent` |
| `EXPLICIT` (`deleteSession`) | `SessionDeletedEvent` |
| other | `IllegalStateException` |

`SessionCreatedEvent` is published directly from `save`. All of them extend `AbstractSessionEvent`. Application code listens with `ApplicationEventListener<...>`.

## WebSocket persistence

`SessionWebSocketEventListener` is active only when the websocket classes are on the classpath and a `SessionStore` bean exists. On `WebSocketMessageProcessedEvent` and `WebSocketSessionClosedEvent` it saves the WebSocket session's attributes if they are a modified `Session`. Save errors are logged and not rethrown.
