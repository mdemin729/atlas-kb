---
title: Architecture
summary: C4-style context and module views of Micronaut Redis - how the core, cache, session and pub/sub modules layer on Lettuce and Micronaut, the key design decisions, and the directory layout.
order: 10
sources:
  - settings.gradle
  - redis-lettuce/build.gradle
  - redis-lettuce-core/build.gradle
  - redis-lettuce-cache/build.gradle
  - redis-lettuce-session/build.gradle
  - redis-lettuce-pubsub/build.gradle
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/RedisConnectionUtil.java
---

# Architecture

Micronaut Redis is a **library**, not a service: it is a set of Maven artifacts that a Micronaut application puts on its classpath. At run time it lives inside the application's `BeanContext`, creates Lettuce client objects from configuration, and talks to one or more Redis servers over the Redis protocol. There is no process, endpoint or schema of its own.

## Context view

```mermaid
flowchart LR
  dev["Application developer"]
  subgraph appproc["Micronaut application process"]
    app["Application code<br/>(beans, controllers, @Cacheable)"]
    lib["Micronaut Redis modules<br/>io.micronaut.redis:*"]
    mn["Micronaut framework<br/>core, cache, session, messaging, http, management"]
  end
  redis[("Redis server<br/>standalone, master/replica or cluster")]
  micrometer["Micrometer MeterRegistry<br/>(optional)"]
  health["Micronaut /health endpoint"]
  dev -->|"adds dependency, configures redis.*"| app
  app --> lib
  lib -->|"SPIs: SyncCache, SessionStore, HealthIndicator, MessageBodyReader/Writer"| mn
  lib -->|"Lettuce, RESP over TCP/TLS"| redis
  lib -->|"command latency metrics"| micrometer
  mn --> health
```

External counterparts:

- **Redis** — the only network dependency. Topology is chosen from configuration (see [core](components/core.md#topology-selection)). The session module requires keyspace notifications (`notify-keyspace-events Egx`).
- **Micronaut framework modules** — this library implements their SPIs rather than defining new abstractions: Micronaut Cache's `SyncCache`/`AsyncCache`, Micronaut Session's `SessionStore`, Micronaut Management's `HealthIndicator`, Micronaut Messaging's `@MessageListener`/`@MessageMapping` stereotypes, Micronaut HTTP's body handler registry and Micronaut Retry.
- **Micrometer** — optional; when a `MeterRegistry` bean exists, Lettuce command latencies are recorded.

## Module (container) view

```mermaid
flowchart TD
  bom["micronaut-redis-bom"]
  agg["micronaut-redis-lettuce<br/>(aggregate, no code)"]
  core["micronaut-redis-lettuce-core<br/>clients, connections, pool, health"]
  cache["micronaut-redis-lettuce-cache<br/>RedisCache, RedisConnectionPoolCache"]
  session["micronaut-redis-lettuce-session<br/>RedisSessionStore"]
  pubsub["micronaut-redis-lettuce-pubsub<br/>listeners, publisher, client"]
  lettuce["io.lettuce:lettuce-core"]
  mncache["micronaut-cache-core"]
  mnsession["micronaut-session"]
  mnmsg["micronaut-messaging, micronaut-http, micronaut-aop"]
  agg --> core
  agg --> cache
  agg --> session
  cache --> core
  session --> core
  pubsub -.->|"implementation"| core
  core --> lettuce
  cache --> mncache
  session --> mnsession
  pubsub --> mnmsg
```

Solid edges are `api` dependencies (transitive to users); the dotted edge is `implementation`. The aggregate `micronaut-redis-lettuce` keeps backward compatibility with releases before the split and deliberately does **not** include pub/sub (`redis-lettuce/build.gradle`).

| Module | Responsibility | Page |
|---|---|---|
| `redis-lettuce-core` | Configuration binding, Lettuce client/connection/pool beans, codecs, ClientResources mutators, health indicator, `RedisConnectionUtil` | [core](components/core.md) |
| `redis-lettuce-cache` | Micronaut Cache implementation | [cache](components/cache.md) |
| `redis-lettuce-session` | Micronaut HTTP session store | [session](components/session.md) |
| `redis-lettuce-pubsub` | Annotation-driven Pub/Sub listeners and publishers | [pub/sub](components/pubsub.md) |
| `redis-lettuce` | Aggregate of core + cache + session | — |
| `redis-bom` | BOM for consumers | — |

## Key design decisions

### Configuration-driven bean graph via `@Requires`

No code chooses between standalone, master/replica and cluster at run time; mutually exclusive `@Requires` conditions on factories do (`redis.uris` present vs missing, `redis.pool.enabled`, `redis.enabled`). This keeps the graph resolvable at compile time (Micronaut's AOT bean definitions) and friendly to GraalVM native image, but means the exposed bean types change with configuration: with `redis.uris` there is no `RedisClient`/`StatefulRedisConnection` default bean, only cluster types.

### Expose Lettuce types directly

Applications inject raw Lettuce types (`RedisClient`, `StatefulRedisConnection<K,V>`, `AsyncPool<…>`). The library adds no wrapper API for commands, so the Lettuce version (`managed-lettuce` in `gradle/libs.versions.toml`) is part of the public contract and is re-exported as `api`.

### Higher-level modules open their own `byte[]` connections

Cache, session and pub/sub never use the application's String connection. They go through `RedisConnectionUtil.openBytesRedisConnection` / `openBytesRedisPubSubConnection`, which look up the named-or-default client and connect with `ByteArrayCodec` (`RedisConnectionUtil.java:123`). This isolates them from whatever codec the application configures, at the cost of extra connections: one per cache (unless pooled), one for the session store plus its pub/sub connection, one per publisher connection name and one per listener connection name.

### Named servers as a parallel bean family

`redis.servers.<name>` produces `@Named` client/connection beans through `@EachProperty`/`@EachBean`. Higher-level modules select a server by name (`server`, `server-name`, `@RedisListener("name")`, `@RedisPubSubClient("name")`) and fall back to the default bean.

### Reuse Micronaut abstractions for serialization

Cache and session values use Micronaut `ObjectSerializer` (Java serialization by default). Pub/Sub bodies use Micronaut HTTP `MessageBodyReader`/`MessageBodyWriter`, so the same JSON/text codecs as HTTP apply and media types are chosen with `@Consumes`/`@Produces`.

### Typed codec connections without breaking the default (7.2.0)

Supplying an unqualified `RedisCodec<K,V>` registers additional typed connection beans at startup instead of replacing the String default, using a custom `RuntimeBeanDefinition` that only matches parameterised requests (`TypedRedisConnectionBeanDefinition.java:50`).

## Directory layout

| Path | Contents |
|---|---|
| `redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/` | Core configuration and factories; `health/` sub-package |
| `redis-lettuce-cache/src/main/java/io/micronaut/configuration/lettuce/cache/` | Cache implementation; `expiration/` sub-package |
| `redis-lettuce-session/src/main/java/io/micronaut/configuration/lettuce/session/` | Session store and configuration |
| `redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/` | `annotation/`, `bind/`, `exception/`, `intercept/`, `processor/` |
| `redis-lettuce/`, `redis-bom/` | Build files only |
| `test-suite-utils/` | Testcontainers Redis helper |
| `test-suite-graal/` | Native-image test application |
| `docs-examples/` | Guide snippets in Java, Groovy, Kotlin and Python |
| `src/main/docs/guide/` | AsciiDoc user guide |
| `buildSrc/` | Gradle convention plugins |

Java packages keep the historical `io.micronaut.configuration.lettuce` root even though the artifacts are `io.micronaut.redis:*`.

## Constraints

- Requires a Micronaut 5 platform (`micronaut = "5.2.9"` in the catalog) and Lettuce 7.x.
- `micronaut-management` and Micrometer are `compileOnly` in core: the health indicator and metrics mutator activate only when the application brings those libraries.
- Binary compatibility is checked against 7.0.0 for core, cache and session.
