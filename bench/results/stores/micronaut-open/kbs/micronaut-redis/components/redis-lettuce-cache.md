---
title: redis-lettuce-cache
summary: Redis-backed Micronaut SyncCache/AsyncCache implementation, its per-cache configuration under redis.caches and the expiration policies.
order: 30
sources:
  - redis-lettuce-cache/src/main/java/io/micronaut/configuration/lettuce/cache/RedisCache.java
  - redis-lettuce-cache/src/main/java/io/micronaut/configuration/lettuce/cache/AbstractRedisCacheConfiguration.java
  - redis-lettuce-cache/src/main/java/io/micronaut/configuration/lettuce/cache/RedisConnectionPoolCache.java
  - redis-lettuce-cache/build.gradle
---

# redis-lettuce-cache

Package `io.micronaut.configuration.lettuce.cache`. Module `micronaut-redis-lettuce-cache`. It depends on `micronaut-cache-core` and `micronaut-retry`.

## Responsibility

Provides a Redis implementation of Micronaut's `SyncCache` (with an inner `RedisAsyncCache` exposing `AsyncCache`) so `@Cacheable` and related annotations store data in Redis.

## Structure

- `RedisCacheConfiguration` (`@EachProperty("redis.caches")`) gives one configuration per named cache. `DefaultRedisCacheConfiguration` (`redis.cache`) provides defaults.
- `AbstractRedisCacheConfiguration` fields: `server`, `keySerializer`, `valueSerializer`, `charset`, `expireAfterWrite`, `expireAfterAccess`, `expirationAfterWritePolicy`, `invalidateScanCount` (default 100), `namespace`, `readRetries`, `insertRetries`.
- `RedisCache` (`@EachBean(RedisCacheConfiguration.class)`) is used when the pool is not enabled (`redis.pool.enabled` false). It opens a byte-array connection for the named `server` via `RedisConnectionUtil.openBytesRedisConnection`, and fails with "No Redis server configured to allow caching" if none can be resolved.
- `RedisConnectionPoolCache` and `RedisAsyncConnectionPoolFactory` are the pooled variant, active when `redis.pool.enabled=true`.
- `AbstractRedisCache` holds the shared serialization and retry logic. It is shared by both variants.
- `expiration/ExpirationAfterWritePolicy` and `ConstantExpirationAfterWritePolicy` compute the TTL per write. A custom policy class name can be set through `expirationAfterWritePolicy`.

## Behaviour notes

- `get(key, type, supplier)` reads a serialized key, deserializes on hit, and otherwise calls the supplier and stores the result.
- Keys are serialized with `DefaultStringKeySerializer` unless `keySerializer` is configured.
- The server named in a cache must exist in `redis.servers` or be the default connection.
