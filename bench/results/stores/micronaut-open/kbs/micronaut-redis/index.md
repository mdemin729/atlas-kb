---
title: micronaut-redis
summary: Micronaut framework integration for Redis built on Lettuce, providing client configuration, caching, HTTP session storage, health checks and annotation-driven Pub/Sub.
order: 0
sources:
  - settings.gradle
  - README.md
---

# micronaut-redis

micronaut-redis is a set of Gradle modules (version 7.2.0) that integrate Redis into Micronaut applications through the Lettuce client. Add the library to an application and set `redis.uri`. Lettuce clients, connections and codecs then become injectable beans, with no hand-written client code.

On top of that core, separate modules supply a Redis-backed Micronaut cache (`@Cacheable` and the `SyncCache`/`AsyncCache` API), an HTTP session store, and Pub/Sub publishers and listeners driven by annotations (new in 7.0). The core also adds a management health indicator and Micrometer command-latency metrics. It supports single servers, primary/replica setups, clusters (`redis.uris`) and multiple named servers (`redis.servers.*`).

Technologies: Java, Gradle with Micronaut build plugins, Lettuce 7.6, Micronaut 5.2, Testcontainers, GraalVM native-image support.

```mermaid
flowchart LR
    app["Micronaut app"] --> mods["micronaut-redis modules"]
    mods --> lettuce["Lettuce"]
    lettuce --> redis[("Redis")]
```

## Pages

- [Architecture](architecture.md): modules, dependencies, design decisions and directory layout.
- [Interfaces](interfaces.md): artifacts, configuration keys and Redis keys provided, and what the library consumes.
- [redis-lettuce-core](components/redis-lettuce-core.md): client, connection and codec factories, named servers, health and metrics.
- [redis-lettuce-cache](components/redis-lettuce-cache.md): Redis-backed `SyncCache`/`AsyncCache` and its configuration.
- [redis-lettuce-session](components/redis-lettuce-session.md): Redis `SessionStore`, key layout and keyspace events.
- [redis-lettuce-pubsub](components/redis-lettuce-pubsub.md): `@RedisPubSubClient`, `@RedisListener` and `@MessageChannel`.
- [Development](development.md): build, tests, CI and release.
