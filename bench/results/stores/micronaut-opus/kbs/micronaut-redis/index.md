---
title: Micronaut Redis
summary: Micronaut integration for Redis via the Lettuce driver - configuration-driven client/connection beans plus Redis-backed caching, HTTP session storage, Pub/Sub messaging and health checks.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - src/main/docs/guide/setup.adoc
---

# Micronaut Redis

Micronaut Redis (`micronaut-projects/micronaut-redis`, group `io.micronaut.redis`, version 7.2.0) is a library that integrates [Redis](https://redis.io) into Micronaut applications through the Lettuce driver (`io.lettuce:lettuce-core`). From `redis.*` configuration it creates and manages Lettuce `RedisClient`/`RedisClusterClient` objects, long-lived connections, Pub/Sub connections and optional connection pools as injectable beans. It supports standalone, master/replica and cluster topologies, multiple named servers, custom codecs, and Micrometer latency metrics.

On top of that foundation it implements several Micronaut SPIs: a Redis-backed **cache** for Micronaut Cache (`@Cacheable` etc.), a Redis-backed HTTP **session store** for Micronaut Session with lifecycle events driven by keyspace notifications, a **health indicator** for the `/health` endpoint, and (since 7.0) an annotation-driven **Pub/Sub messaging** model with `@RedisListener`, `@RedisPubSubClient` and `RedisPubSubPublisher`.

The repository is a Gradle multi-project that publishes five modules plus a BOM. It has no runtime process, endpoint or database schema of its own: everything runs inside the consuming application and talks to an external Redis server.

**Main technologies:** Java, Micronaut 5 (core, cache, session, messaging, http, management, retry), Lettuce 7.6, Reactor, Micrometer (optional), Gradle with Micronaut build plugins, JUnit + Testcontainers, GraalVM native image; documentation examples in Java, Groovy, Kotlin and Python.

## Context

```mermaid
flowchart LR
  subgraph app["Micronaut application"]
    code["Application code"]
    core["micronaut-redis-lettuce-core"]
    cache["micronaut-redis-lettuce-cache"]
    session["micronaut-redis-lettuce-session"]
    pubsub["micronaut-redis-lettuce-pubsub"]
  end
  redis[("Redis server or cluster")]
  mn["Micronaut Cache, Session, Messaging, Management"]
  code --> core
  code --> cache
  code --> session
  code --> pubsub
  cache --> core
  session --> core
  pubsub --> core
  cache --> mn
  session --> mn
  pubsub --> mn
  core -->|"Lettuce"| redis
```

## Pages

- [Architecture](architecture.md) — C4-style context and module views of Micronaut Redis - how the core, cache, session and pub/sub modules layer on Lettuce and Micronaut, the key design decisions, and the directory layout.
- [Interfaces](interfaces.md) — What Micronaut Redis provides (Maven artifacts, injectable beans, annotations, Redis keys and the session-created channel) and consumes (Redis, keyspace notifications, Lettuce and Micronaut libraries, configuration).
- [redis-lettuce-core](components/core.md) — How micronaut-redis-lettuce-core turns redis.* configuration into Lettuce RedisClient, RedisClusterClient, connection, pool and health-indicator beans, including named servers and typed codecs.
- [redis-lettuce-cache](components/cache.md) — How micronaut-redis-lettuce-cache implements Micronaut SyncCache/AsyncCache on Redis - per-cache configuration, key namespacing, serialization, expiry, retries and the pooled variant.
- [redis-lettuce-session](components/session.md) — How RedisSessionStore persists Micronaut HTTP sessions in Redis hashes, tracks expiry with keyspace notifications and a sorted set, and publishes session lifecycle events.
- [redis-lettuce-pubsub](components/pubsub.md) — How @RedisListener/@MessageChannel listeners, RedisPubSubPublisher and declarative @RedisPubSubClient interfaces work, including body codecs, argument binding, executors, error handling and graceful shutdown.
- [Runtime flows](flows.md) — Sequence diagrams for application startup bean creation, a cached method call, HTTP session save and expiry, and Pub/Sub listening and publishing.
- [Configuration reference](configuration.md) — All configuration properties the modules bind (redis.*, redis.servers.*, redis.cache/caches, redis.pool, redis.health, redis.pubsub, micronaut.session.http.redis) with defaults and the classes that read them.
- [Development, build and CI](development.md) — How to build and test the Gradle multi-project (Testcontainers Redis, docs-examples in four languages, GraalVM native suite), the convention plugins in buildSrc, and the GitHub Actions pipelines.
