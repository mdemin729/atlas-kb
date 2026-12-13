---
title: redis-lettuce-session
summary: Redis-backed HTTP SessionStore for Micronaut Session, covering its Redis key layout, keyspace-event expiry and the micronaut.session.http.redis settings.
order: 40
sources:
  - redis-lettuce-session/src/main/java/io/micronaut/configuration/lettuce/session/RedisSessionStore.java
  - redis-lettuce-session/src/main/java/io/micronaut/configuration/lettuce/session/RedisHttpSessionConfiguration.java
  - redis-lettuce-session/build.gradle
---

# redis-lettuce-session

Package `io.micronaut.configuration.lettuce.session`. It depends on `micronaut-session` and the core module.

## Responsibility

`RedisSessionStore` implements `SessionStore<RedisSession>`. It is `@Primary` and `@Replaces(InMemorySessionStore.class)`. It is active only when `micronaut.session.http.redis.enabled=true` (`RedisSessionStore.REDIS_SESSION_ENABLED`, also in `package-info.java`).

## Storage layout (from class Javadoc)

| Redis key | Type | Purpose |
|---|---|---|
| `micronaut:session:sessions:[SESSION_ID]` | hash | Session data. TTL is the session expiry plus 5 minutes. |
| `micronaut:session:expiry:[SESSION_ID]` | string | Exact expiry entry that triggers expiry events |
| `micronaut:session:active-sessions` | sorted set | Active sessions ordered by expiry |
| `micronaut:session:event:session-created` | Pub/Sub topic | Published when a session is created (`getSessionCreatedTopic`) |

The prefix is `RedisHttpSessionConfiguration.namespace`, which defaults to `micronaut:session:`. `activeSessionsKey` and `sessionCreatedTopic` can be overridden.

## Behaviour notes

- Expired sessions are simply not returned by `findSession`.
- A scheduled job runs every minute (`expiredSessionCheck`, default 1 minute). It touches keys in the sorted set that expire in that minute so Redis emits expiry events promptly.
- The store listens on keyspace notifications. It tries to enable `notify-keyspace-events Egx` programmatically. Set `enableKeyspaceEvents=false` to opt out, in which case the Redis server must be configured separately.
- It publishes `SessionCreatedEvent`, `SessionDeletedEvent` and `SessionExpiredEvent` through `ApplicationEventPublisher`.
- Values are serialized with the configured `ObjectSerializer`, `JdkSerializer` by default. The `writeMode` setting defaults to `BATCH`. The `serverName` option selects a named Redis server.
- `@TypeHint` registers Lettuce Pub/Sub command classes for GraalVM native image.
