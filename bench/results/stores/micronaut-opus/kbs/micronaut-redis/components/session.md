---
title: redis-lettuce-session (HTTP sessions in Redis)
summary: How RedisSessionStore persists Micronaut HTTP sessions in Redis hashes, tracks expiry with keyspace notifications and a sorted set, and publishes session lifecycle events.
order: 50
sources:
  - redis-lettuce-session/build.gradle
  - redis-lettuce-session/src/main/java/io/micronaut/configuration/lettuce/session/RedisSessionStore.java
  - redis-lettuce-session/src/main/java/io/micronaut/configuration/lettuce/session/RedisHttpSessionConfiguration.java
  - src/main/docs/guide/sessions.adoc
---

# redis-lettuce-session (HTTP sessions in Redis)

`redis-lettuce-session` (artifact `io.micronaut.redis:micronaut-redis-lettuce-session`) provides a `SessionStore` for Micronaut Session (`io.micronaut.session:micronaut-session`, an `api` dependency). It consists of two classes:

| Class | Role |
|---|---|
| `RedisHttpSessionConfiguration` | `@ConfigurationProperties("redis")` nested in Micronaut's `HttpSessionConfiguration`, i.e. bound under `micronaut.session.http.redis` |
| `RedisSessionStore` | `@Singleton @Primary @Replaces(InMemorySessionStore.class)`; active only when `micronaut.session.http.redis.enabled=true` (`RedisSessionStore.java:114-117`) |

The design is, per its Javadoc, "partially inspired by Spring Session".

## Redis data layout

With the default namespace `micronaut:session:` (`RedisHttpSessionConfiguration.java:42`):

| Key / channel | Redis type | Content | TTL |
|---|---|---|---|
| `micronaut:session:sessions:<id>` | hash | `Creation-Time` (epoch ms), `Last-Accessed` (epoch ms), `Max-Inactive-Interval` (seconds), `attr:<name>` (serialized value) | max-inactive + 5 minutes |
| `micronaut:session:expiry:<id>` | string | max-inactive seconds | exactly max-inactive |
| `micronaut:session:active-sessions` | sorted set | session ids scored by expiry epoch ms | none |
| `micronaut:session:event:session-created` | pub/sub channel | session id published on first save | — |

`session-created-topic` and `active-sessions-key` can be overridden; otherwise they derive from the namespace. Values are serialized with the configured `value-serializer` or the injected default `ObjectSerializer` (Java serialization unless another is configured, e.g. `io.micronaut.jackson.serialize.JacksonObjectSerializer` per `sessions.adoc`).

```mermaid
erDiagram
  SESSION_HASH ||--|| EXPIRY_KEY : "same id"
  ACTIVE_SESSIONS ||--o{ SESSION_HASH : "tracks id"
  SESSION_HASH {
    string Creation_Time
    string Last_Accessed
    string Max_Inactive_Interval
    bytes attr_NAME
  }
  EXPIRY_KEY {
    string seconds
  }
  ACTIVE_SESSIONS {
    string session_id
    double expiry_epoch_ms
  }
```

## Startup behaviour

The constructor (`RedisSessionStore.java:154`) does a lot of work eagerly:

1. Finds the `StatefulRedisPubSubConnection` bean (named after `server-name` if set) and registers itself as listener.
2. Opens a dedicated `byte[]` connection via `RedisConnectionUtil.openBytesRedisConnection` (standalone, master/replica or cluster).
3. Subscribes: `PSUBSCRIBE __keyevent@*:del __keyevent@*:expired` and `SUBSCRIBE <session-created-topic>`. Failure aborts startup with `ConfigurationException`.
4. If `enable-keyspace-events` (default `true`), runs `CONFIG SET notify-keyspace-events Egx`; failure only logs a warning (managed Redis services often forbid `CONFIG`).
5. Schedules a task on the `scheduled` executor every `expired-session-check` (default 1 minute) that reads `ZRANGEBYSCORE active-sessions [now-1m, now+1m]` and issues a `GET` on each expiry key, so Redis notices and emits the `expired` event promptly. The executor must be a `ScheduledExecutorService`.

## Save path and write modes

`save(session)` computes a delta (`RedisSession.delta`): for a new session all metadata and attributes; for an existing one `Last-Accessed`, `Max-Inactive-Interval` and modified attributes. Removed attributes are `HDEL`eted first. Then `saveSessionDelta` (`RedisSessionStore.java:348`):

- `HMSET` the hash.
- For a new session, `PUBLISH` the id to the session-created topic.
- `EXPIRE` the hash at max-inactive + 5 min, `SETEX` the expiry key, `ZADD` to the active set.
- If max-inactive is zero (this is how `deleteSession` works), `DEL` the expiry key and write the hash; the `del` keyspace event then drives cleanup.

`write-mode` (`RedisHttpSessionConfiguration.WriteMode`):

| Mode | Behaviour |
|---|---|
| `BATCH` (default) | Changes are only written on `save()` |
| `BACKGROUND` | Additionally `HSET`/`HDEL` each attribute change immediately (write-behind); errors are logged and ignored |

## Event handling

`RedisSessionStore` extends Lettuce `RedisPubSubAdapter<String,String>`:

- Message on the session-created topic → loads the session and publishes `SessionCreatedEvent`.
- Pattern message whose payload starts with `<namespace>expiry:` on a `:del` or `:expired` pattern → `ZREM` from the active set, load the session (allowing expired), publish `SessionExpiredEvent` or `SessionDeletedEvent`.

Because the hash outlives the expiry key by five minutes, the session data is still readable when the expiry event arrives. `findSession` hides expired sessions and updates `Last-Accessed` in memory.

See [Runtime flows](../flows.md#http-session-lifecycle) for the sequence diagram.

## Constraints

- Keyspace notifications (`Egx`) must be enabled on the server, programmatically or manually; otherwise expiry/deletion events never fire.
- The pattern subscription `__keyevent@*` listens on all databases; every instance of the application receives every event and publishes local events.
- In cluster mode keyspace notifications are node-local; whether the single pub/sub connection receives events from all nodes is not determined from the repository.
