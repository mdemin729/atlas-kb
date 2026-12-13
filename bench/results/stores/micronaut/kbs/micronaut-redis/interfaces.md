---
title: Interfaces
summary: Maven artifacts, annotations, beans and config keys micronaut-redis provides, and the Redis servers, Micronaut modules and Lettuce it consumes.
order: 70
sources:
  - redis-lettuce-core/build.gradle
  - redis-lettuce-cache/build.gradle
  - redis-lettuce-session/build.gradle
  - redis-lettuce-pubsub/build.gradle
  - redis-lettuce/build.gradle
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/RedisSetting.java
  - redis-lettuce-session/src/main/java/io/micronaut/configuration/lettuce/session/RedisSessionStore.java
provides:
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-lettuce"
    note: Aggregator of core, cache and session
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-lettuce-core"
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-lettuce-cache"
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-lettuce-session"
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-lettuce-pubsub"
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-bom"
  - kind: datastore
    name: "micronaut:session:"
    note: Redis key namespace used by the session store
  - kind: topic
    name: "micronaut:session:event:session-created"
    note: Redis Pub/Sub channel published when a session is created (default)
consumes:
  - kind: package
    name: "io.lettuce:lettuce-core"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-core"
  - kind: package
    name: "io.micronaut.session:micronaut-session"
  - kind: package
    name: "io.micronaut:micronaut-retry"
  - kind: package
    name: "io.micronaut:micronaut-messaging"
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: Optional, for the health indicator
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-core"
    note: Optional, for command latency metrics
  - kind: service
    name: "Redis server"
    note: Configured through redis.uri, redis.uris or redis.servers.*
---

# Interfaces

Maven group and artifact IDs are inferred from the `parentModuleId = "io.micronaut.redis:micronaut-redis-lettuce"` descriptors and the project names (`useStandardizedProjectNames`, for example `:micronaut-redis-lettuce-core`). Published coordinates were not verified against a registry.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `micronaut-redis-lettuce-core` | `RedisClient`, `RedisClusterClient`, connection and `RedisCodec` beans, `RedisHealthIndicator`; exposes Lettuce as `api` | `redis-lettuce-core/build.gradle` |
| package | `micronaut-redis-lettuce-cache` | `RedisCache` (`SyncCache`/`AsyncCache`) | `redis-lettuce-cache/build.gradle` |
| package | `micronaut-redis-lettuce-session` | `RedisSessionStore` | `redis-lettuce-session/build.gradle` |
| package | `micronaut-redis-lettuce-pubsub` | `@RedisPubSubClient`, `@RedisListener`, `@MessageChannel` | `redis-lettuce-pubsub/build.gradle` |
| package | `micronaut-redis-lettuce`, `micronaut-redis-bom` | Aggregator and BOM | `redis-lettuce/build.gradle`, `redis-bom/build.gradle` |
| config | `redis.*` | `uri`, `uris`, `replica-uris`, `read-from`, `servers.<name>`, `pool`, `cache`, `caches`, `health`, `pubsub` | `RedisSetting.java` |
| config | `micronaut.session.http.redis.enabled` | Activates `RedisSessionStore` | `RedisSessionStore.java:121` |
| datastore | `micronaut:session:` keys | `sessions:<id>`, `expiry:<id>`, `active-sessions` | `RedisHttpSessionConfiguration.java` |
| topic | `micronaut:session:event:session-created` | Pub/Sub channel, configurable | `RedisHttpSessionConfiguration.java:69` |
| health | `redis(<name>)` | Management health indicator named `redis` | `RedisHealthIndicator.java:66` |

The library has no HTTP endpoints, CLI or scheduled jobs of its own. The session store runs an internal periodic task.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | Redis server or cluster | Standalone, primary/replica or cluster, addressed by `redis.uri`, `redis.uris` or `redis.servers.<name>.uri` | `DefaultRedisClientFactory.java`, `DefaultRedisClusterClientFactory.java` |
| package | `io.lettuce:lettuce-core` | Version 7.6.0.RELEASE | `gradle/libs.versions.toml` |
| package | `micronaut-cache-core` | Cache SPI | `redis-lettuce-cache/build.gradle` |
| package | `micronaut-retry` | Read and insert retries | `redis-lettuce-cache/build.gradle` |
| package | `micronaut-session` | Session SPI | `redis-lettuce-session/build.gradle` |
| package | `micronaut-aop`, `micronaut-http`, `micronaut-messaging` | Pub/Sub annotations and advice | `redis-lettuce-pubsub/build.gradle` |
| package | `micronaut-management`, `micronaut-micrometer-core` | `compileOnly`, optional health and metrics | `redis-lettuce-core/build.gradle` |
| config | Redis keyspace notifications `notify-keyspace-events Egx` | Session store tries to set it with `CONFIG SET` | `RedisSessionStore.java` |
