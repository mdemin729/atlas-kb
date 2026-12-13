---
title: Configuration reference
summary: All configuration properties the modules bind (redis.*, redis.servers.*, redis.cache/caches, redis.pool, redis.health, redis.pubsub, micronaut.session.http.redis) with defaults and the classes that read them.
order: 80
sources:
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/RedisSetting.java
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/AbstractRedisConfiguration.java
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/DefaultRedisConnectionPoolConfiguration.java
  - redis-lettuce-cache/src/main/java/io/micronaut/configuration/lettuce/cache/AbstractRedisCacheConfiguration.java
  - redis-lettuce-session/src/main/java/io/micronaut/configuration/lettuce/session/RedisHttpSessionConfiguration.java
  - redis-lettuce-pubsub/src/main/java/io/micronaut/configuration/lettuce/pubsub/RedisPubSubConfiguration.java
  - src/main/docs/guide/config.adoc
  - src/main/docs/guide/setup.adoc
---

# Configuration reference

All property names come from `RedisSetting` (`redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/RedisSetting.java`) and the `@ConfigurationProperties` classes listed below. Micronaut's relaxed binding applies (kebab-case in YAML).

## Server connection: `redis` and `redis.servers.<name>`

Bound by `DefaultRedisConfiguration` (prefix `redis`) and `NamedRedisServersConfiguration` (prefix `redis.servers.<name>`). Both extend `AbstractRedisConfiguration`, which extends Lettuce `RedisURI`, so every writable `RedisURI` property (host, port, database, ssl, start-tls, verify-peer, timeout, client-name, sentinel settings, …) can also be set.

| Property | Default | Effect |
|---|---|---|
| `redis.enabled` | enabled | `false` disables the default configuration and therefore default clients and caches |
| `redis.uri` | — | Single server URI (Lettuce URI syntax, may embed credentials) |
| `redis.uris` | — | List of URIs; switches to `RedisClusterClient` (default server only) |
| `redis.replica-uris` | — | With `redis.uri`, creates a master/replica connection |
| `redis.read-from` | — | Lettuce `ReadFrom.valueOf` name, e.g. `replicaPreferred`; for master/replica and cluster |
| `redis.host` / `redis.port` | `localhost` / `6379` | Used when no `uri` is set |
| `redis.password` / `redis.authentication` | — | Password; applied even when `redis.uri` is set |
| `redis.timeout`, `redis.database`, `redis.ssl`, `redis.start-tls`, `redis.verify-peer` | Lettuce defaults | Re-applied on top of `uri`/`uris`/`replica-uris` when explicitly set |
| `redis.io-thread-pool-size` | Lettuce default (CPU count) | `ClientResources` I/O threads |
| `redis.computation-thread-pool-size` | Lettuce default (CPU count) | `ClientResources` computation threads |
| `redis.metrics.command-latency-recorder.enabled` | Lettuce `MicrometerOptions` default | Requires a Micrometer `MeterRegistry` bean |
| `…command-latency-recorder.histogram` | `true` | |
| `…command-latency-recorder.local-distinction` | Lettuce default | Per-connection metrics |
| `…command-latency-recorder.min-latency` / `max-latency` | Lettuce defaults | Durations |
| `…command-latency-recorder.target-percentiles` | Lettuce defaults | List of doubles |

Named servers accept the same keys under `redis.servers.<name>.` and yield `@Named("<name>")` beans. Do not confuse the server entry `redis.servers.<name>` with the cache option `server`.

## Connection pool: `redis.pool`

`DefaultRedisConnectionPoolConfiguration` (`DefaultRedisConnectionPoolConfiguration.java:31`).

| Property | Default | Effect |
|---|---|---|
| `redis.pool.enabled` | `false` | Enables `AsyncPool` beans for the application **and** switches every cache to `RedisConnectionPoolCache` |
| `redis.pool.min-idle` | Lettuce `BoundedPoolConfig` default | |
| `redis.pool.max-idle` | Lettuce default | |
| `redis.pool.max-total` | Lettuce default | |

## Health: `redis.health`

| Property | Default | Effect |
|---|---|---|
| `redis.health.enabled` | `true` | Registers `RedisHealthIndicator` (needs `micronaut-management`) |
| `redis.health.reuse-connection` | `false` | Reuse an existing connection bean instead of opening a new one per check |

## Caches: `redis.cache` and `redis.caches.<name>`

`DefaultRedisCacheConfiguration` (defaults) and `RedisCacheConfiguration` (per cache); both require Micronaut Cache's `SyncCache` on the classpath.

| Property | Default | Per-cache fallback to `redis.cache`? |
|---|---|---|
| `server` | default server | yes |
| `namespace` | none (prefix = cache name) | yes |
| `key-serializer` | `DefaultStringKeySerializer` | yes |
| `value-serializer` | `JdkSerializer` | yes |
| `charset` | `micronaut.application.default-charset` | no |
| `expire-after-write` | none | no |
| `expiration-after-write-policy` | none (FQCN of `ExpirationAfterWritePolicy`) | no |
| `expire-after-access` | none | yes |
| `invalidate-scan-count` | `100` | no |
| `read-retries` | `0` | yes |
| `insert-retries` | `0` | yes |

Fallback behaviour is taken from `AbstractRedisCache.java:81-130`.

## HTTP sessions: `micronaut.session.http.redis`

`RedisHttpSessionConfiguration` is nested inside Micronaut's `HttpSessionConfiguration`; the enabling flag is `RedisSessionStore.REDIS_SESSION_ENABLED` = `SessionSettings.HTTP + ".redis.enabled"`. It also inherits the base HTTP session properties (e.g. max inactive interval) from Micronaut Session.

| Property | Default | Effect |
|---|---|---|
| `micronaut.session.http.redis.enabled` | not set (store inactive) | `true` activates `RedisSessionStore` |
| `…namespace` | `micronaut:session:` | Key prefix (empty values are ignored) |
| `…server-name` | default server | Named server to use |
| `…session-created-topic` | `<namespace>event:session-created` | Pub/sub channel |
| `…active-sessions-key` | `<namespace>active-sessions` | Sorted-set key |
| `…value-serializer` | injected default `ObjectSerializer` | Attribute serializer class |
| `…charset` | `UTF-8` | |
| `…enable-keyspace-events` | `true` | Run `CONFIG SET notify-keyspace-events Egx` at startup |
| `…write-mode` | `BATCH` | `BATCH` or `BACKGROUND` |
| `…expired-session-check` | `1m` | Period of the expiry-touch job |

## Pub/Sub: `redis.pubsub`

| Property | Default | Effect |
|---|---|---|
| `redis.pubsub.default-body-media-type` | `application/json` | Media type when no `@Consumes`/`@Produces` is present |

## Secrets

Credentials are supplied through `redis.uri` / `redis.password` / `redis.authentication` (or per named server). The repository contains no credentials; test configuration obtains `redis.uri` from a Testcontainers Redis container (`test-suite-utils/src/main/java/io/micronaut/redis/testcontainers/Redis.java`).
