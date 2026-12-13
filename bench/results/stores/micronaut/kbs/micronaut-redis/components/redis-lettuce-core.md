---
title: redis-lettuce-core
summary: Lettuce client, connection, codec, config, health-check and metrics beans that all other micronaut-redis modules build on; explains default, cluster and named-server factories.
order: 20
sources:
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/AbstractRedisClientFactory.java
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/DefaultRedisClientFactory.java
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/DefaultRedisClusterClientFactory.java
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/NamedRedisClientFactory.java
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/health/RedisHealthIndicator.java
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/RedisSetting.java
---

# redis-lettuce-core

Package `io.micronaut.configuration.lettuce`. Module `micronaut-redis-lettuce-core`.

## Responsibility

Turns `redis.*` configuration into injectable Lettuce beans: `RedisClient`, `RedisClusterClient`, `StatefulRedisConnection`, `StatefulRedisClusterConnection`, `StatefulRedisPubSubConnection` and `RedisCodec`.

## Configuration keys (`RedisSetting`)

| Key | Meaning |
|---|---|
| `redis.uri` | Single server URI |
| `redis.uris` | Cluster node URIs; switches to the cluster factory |
| `redis.replica-uris` | Read replicas for primary/replica mode |
| `redis.read-from` | Lettuce `ReadFrom` preference |
| `redis.servers.<name>` | Named servers (`NamedRedisServersConfiguration`) |
| `redis.pool` | Connection pool (`DefaultRedisConnectionPoolConfiguration`, off by default) |
| `redis.cache`, `redis.caches` | Used by the cache module |
| `redis.health.*` | `RedisHealthIndicatorConfiguration`; `redis.health.enabled` toggles the indicator |
| `redis.metrics.command-latency-recorder.*` | Micrometer latency recorder options |

## Factories

- `DefaultRedisClientFactory` (`@Requires(missingProperty = redis.uris)`) builds `@Primary` beans. With both `redis.uri` and `redis.replica-uris` it connects with `MasterReplica.connect` and applies `read-from`.
- `DefaultRedisClusterClientFactory` (`@Requires(property = redis.uris)`) builds a `RedisClusterClient`. It throws `ConfigurationException("Redis URIs must be specified")` if the list is empty.
- `NamedRedisClientFactory` uses `@EachBean(NamedRedisServersConfiguration.class)`. It looks up a codec and `ClientResources` bean with the same name qualifier and falls back to the primary ones. Beans have `preDestroy` hooks (`shutdown` or `close`).
- `AbstractRedisClientFactory` holds the shared logic: it builds `ClientResources` by applying every `ClientResourcesMutator`, then creates the client from a `RedisURI` or from the configuration object.
- Other classes (`RedisConnectionPoolFactory`, `TopLevelRedisConnectionRegistrar`, `TopLevelRedisClusterConnectionRegistrar`, `TypedRedisConnectionBeanDefinition`) register connection beans for the pooled and top-level typed cases. Their internals were not read in detail.
- `RedisConnectionUtil` is a helper other modules use to open byte-array connections by server name (used in `RedisCache` and `RedisSessionStore`).

## Codecs

`DefaultRedisCodecFactory` supplies the primary `RedisCodec`. A `RedisCodec` bean named after a server overrides it for that server. The docs-examples `codecs-*` projects demonstrate this.

## Health indicator

`RedisHealthIndicator` (`redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/health/RedisHealthIndicator.java`) is active when `micronaut-management` is on the classpath. It iterates active `RedisClient` and `RedisClusterClient` registrations, sends `PING` with a 3 second timeout and 3 retries, and reports under the name `redis(<connection name>)`. With `RedisHealthIndicatorConfiguration.isReuseConnection()` it reuses an existing connection instead of opening a new one.

## Metrics

`MetricsClientResourceMutator` adds a `MicrometerCommandLatencyRecorder` when a `MeterRegistry` bean exists, using the per-server recorder configuration if present. `ThreadPoolClientResourceMutator` tunes the client thread pools (details not read).
