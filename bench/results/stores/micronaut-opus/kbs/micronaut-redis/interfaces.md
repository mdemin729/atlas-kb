---
title: Interfaces
summary: What Micronaut Redis provides (Maven artifacts, injectable beans, annotations, Redis keys and the session-created channel) and consumes (Redis, keyspace notifications, Lettuce and Micronaut libraries, configuration).
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - redis-lettuce/build.gradle
  - redis-lettuce-core/build.gradle
  - redis-lettuce-cache/build.gradle
  - redis-lettuce-session/build.gradle
  - redis-lettuce-pubsub/build.gradle
  - redis-bom/build.gradle
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/RedisSetting.java
  - redis-lettuce-session/src/main/java/io/micronaut/configuration/lettuce/session/RedisSessionStore.java
  - redis-lettuce-session/src/main/java/io/micronaut/configuration/lettuce/session/RedisHttpSessionConfiguration.java
provides:
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-lettuce"
    note: Aggregate of core, cache and session (no pub/sub)
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-lettuce-core"
    note: Lettuce client/connection beans, pool, health indicator
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-lettuce-cache"
    note: Micronaut Cache implementation on Redis
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-lettuce-session"
    note: Redis-backed Micronaut HTTP SessionStore
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-lettuce-pubsub"
    note: "@RedisListener, @RedisPubSubClient, RedisPubSubPublisher"
  - kind: package
    name: "io.micronaut.redis:micronaut-redis-bom"
    note: Bill of materials
  - kind: topic
    name: "micronaut:session:event:session-created"
    note: Redis pub/sub channel; session id published on first save (default namespace)
  - kind: datastore
    name: "micronaut:session:"
    note: Redis keyspace for session hashes, expiry keys and the active-sessions sorted set (default namespace)
consumes:
  - kind: service
    name: "redis"
    note: Redis server(s) addressed by redis.uri / redis.uris / redis.servers.*
  - kind: topic
    name: "__keyevent@*:expired"
    note: Redis keyspace notification pattern used by the session store
  - kind: topic
    name: "__keyevent@*:del"
    note: Redis keyspace notification pattern used by the session store
  - kind: package
    name: "io.lettuce:lettuce-core"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-core"
  - kind: package
    name: "io.micronaut.session:micronaut-session"
  - kind: package
    name: "io.micronaut:micronaut-retry"
  - kind: package
    name: "io.micronaut:micronaut-aop"
  - kind: package
    name: "io.micronaut:micronaut-http"
  - kind: package
    name: "io.micronaut:micronaut-messaging"
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: Optional (compileOnly) - enables RedisHealthIndicator
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-core"
    note: Optional (compileOnly) - enables Lettuce command latency metrics
---

# Interfaces

Micronaut Redis is an in-process library. Everything it "provides" is either a Maven artifact with a Java API and bean contract, or Redis state that other processes could observe. Everything it "consumes" is a Redis server, Redis-generated notifications, libraries and configuration. It exposes no HTTP endpoints of its own; it only contributes a `redis` entry to the application's Micronaut `/health` endpoint.

## Provides

### Artifacts and Redis-visible contracts

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.redis:micronaut-redis-lettuce` | Aggregate (`api`) of core, cache and session; no sources | `redis-lettuce/build.gradle`, `settings.gradle` (`useStandardizedProjectNames`) |
| package | `io.micronaut.redis:micronaut-redis-lettuce-core` | Configuration, client/connection/pool factories, health | `redis-lettuce-core/build.gradle` |
| package | `io.micronaut.redis:micronaut-redis-lettuce-cache` | `RedisCache`, `RedisConnectionPoolCache` | `redis-lettuce-cache/build.gradle` |
| package | `io.micronaut.redis:micronaut-redis-lettuce-session` | `RedisSessionStore` | `redis-lettuce-session/build.gradle` |
| package | `io.micronaut.redis:micronaut-redis-lettuce-pubsub` | Pub/Sub messaging (since 7.0) | `redis-lettuce-pubsub/build.gradle` |
| package | `io.micronaut.redis:micronaut-redis-bom` | BOM | `redis-bom/build.gradle` |
| topic | `micronaut:session:event:session-created` | Redis pub/sub channel; payload is the session id. Configurable via `micronaut.session.http.redis.session-created-topic` or derived from `namespace` | `RedisHttpSessionConfiguration.java:39`, `RedisSessionStore.java:370` |
| datastore | `micronaut:session:` | Keys `…sessions:<id>` (hash), `…expiry:<id>` (string), `…active-sessions` (sorted set); prefix configurable via `namespace` | `RedisSessionStore.java:101-105`, `RedisSessionStore.java:427` |
| datastore | cache keys `<namespace>:<cache>:…` or `<cache>:…` | One string key per cache entry; names depend entirely on application configuration, so not listed in the frontmatter | `AbstractRedisCache.java:607` |
| other | Health indicator `redis` | Contributes `redis` / `redis(<client>)` results to Micronaut `/health` | `health/RedisHealthIndicator.java:66` |

### Injectable beans (Java API)

| Bean type | Condition | Evidence |
|---|---|---|
| `io.lettuce.core.RedisClient` (`@Primary`) | `redis.*` set, no `redis.uris` | `DefaultRedisClientFactory.java:55` |
| `StatefulRedisConnection<K,V>` (`@Primary`, String codec by default) | same | `DefaultRedisClientFactory.java:71` |
| `StatefulRedisPubSubConnection<K,V>` | always with a default or named server | `DefaultRedisClientFactory.java:112` |
| `io.lettuce.core.cluster.RedisClusterClient`, `StatefulRedisClusterConnection<K,V>`, `StatefulRedisClusterPubSubConnection<K,V>` | `redis.uris` set | `DefaultRedisClusterClientFactory.java:63-139` |
| `@Named("<name>")` `RedisClient`, `StatefulRedisConnection`, `StatefulRedisPubSubConnection` | per `redis.servers.<name>` | `NamedRedisClientFactory.java:71-123` |
| Typed `StatefulRedisConnection<K,V>` / `StatefulRedisClusterConnection<K,V>` / `StatefulRedisPubSubConnection<K,V>` | per unqualified custom `RedisCodec<K,V>` bean (7.2.0) | `TopLevelRedisConnectionRegistrar.java:56` |
| `AsyncPool<StatefulRedisConnection<K,V>>` / `AsyncPool<StatefulRedisClusterConnection<K,V>>` | `redis.pool.enabled=true` | `RedisConnectionPoolFactory.java:71-119` |
| `RedisCodec<String,String>` (`@Primary`) | always | `DefaultRedisCodecFactory.java:32` |
| `SyncCache` per `redis.caches.<name>` | cache module present | `RedisCache.java:52`, `RedisConnectionPoolCache.java:55` |
| `SessionStore` (`RedisSessionStore`) replacing `InMemorySessionStore` | `micronaut.session.http.redis.enabled=true` | `RedisSessionStore.java:114-117` |
| `RedisPubSubPublisher` | pub/sub module and a Redis configuration bean | `RedisPubSubPublisher.java:42` |

### Extension points and annotations

| Kind | Name | Details | Evidence |
|---|---|---|---|
| SPI | `ClientResourcesMutator` | Customise Lettuce `ClientResources` per server | `ClientResourcesMutator.java` |
| SPI | `ExpirationAfterWritePolicy` | Per-value cache TTL in ms | `cache/expiration/ExpirationAfterWritePolicy.java` |
| SPI | `RedisListenerExceptionHandler` | Handle listener failures | `pubsub/exception/RedisListenerExceptionHandler.java` |
| annotation | `@RedisListener`, `@MessageChannel`, `@RedisPubSubClient` | Pub/Sub programming model | `pubsub/annotation/` |
| utility | `RedisConnectionUtil` (`@Internal`) | Named-or-default lookups, `byte[]` connections; public but internal | `RedisConnectionUtil.java:45` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `redis` | Redis server(s); default `localhost:6379` when nothing else is set; standalone, master/replica (`MasterReplica`) or cluster | `AbstractRedisConfiguration.java:50`, `DefaultRedisClientFactory.java:74` |
| topic | `__keyevent@*:expired` | `PSUBSCRIBE` by the session store | `RedisSessionStore.java:204-207` |
| topic | `__keyevent@*:del` | `PSUBSCRIBE` by the session store | `RedisSessionStore.java:204-207` |
| topic | application channels/patterns | Whatever `@MessageChannel` declares; names are application-defined | `processor/RedisListenerMethodProcessor.java:126` |
| other | Redis `CONFIG SET notify-keyspace-events Egx` | Issued at session-store startup unless `enable-keyspace-events=false` | `RedisSessionStore.java:213-229` |
| package | `io.lettuce:lettuce-core` | Redis driver, `api` of core (7.6.0.RELEASE managed) | `redis-lettuce-core/build.gradle`, `gradle/libs.versions.toml` |
| package | `io.micronaut.cache:micronaut-cache-core` | `api` of cache | `redis-lettuce-cache/build.gradle` |
| package | `io.micronaut:micronaut-retry` | `implementation` of cache | `redis-lettuce-cache/build.gradle` |
| package | `io.micronaut.session:micronaut-session` | `api` of session | `redis-lettuce-session/build.gradle` |
| package | `io.micronaut:micronaut-aop`, `io.micronaut:micronaut-http`, `io.micronaut:micronaut-messaging` | `api` of pub/sub | `redis-lettuce-pubsub/build.gradle` |
| package | `io.micronaut:micronaut-management` | `compileOnly` of core; optional at run time | `redis-lettuce-core/build.gradle` |
| package | `io.micronaut.micrometer:micronaut-micrometer-core` | `compileOnly` of core; optional at run time | `redis-lettuce-core/build.gradle` |
| package | Reactor (`reactor.core.publisher`) | Used by `RedisHealthIndicator`; arrives transitively (exact provider not determined from the repository) | `health/RedisHealthIndicator.java:39` |
| configuration | `redis.*`, `redis.servers.*`, `redis.cache`, `redis.caches.*`, `redis.pool.*`, `redis.health.*`, `redis.pubsub.*`, `micronaut.session.http.redis.*` | See [Configuration reference](configuration.md) | `RedisSetting.java` |
| secret | `redis.password`, `redis.authentication`, credentials inside `redis.uri` | Names only | `AbstractRedisConfiguration.java:115`, `src/main/docs/guide/setup.adoc` |
| executor | `blocking`, `io`, `scheduled` | Named Micronaut executors used by pub/sub, health and session | `RedisListener.java`, `RedisHealthIndicator.java:89`, `RedisSessionStore.java:160` |
