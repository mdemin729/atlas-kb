---
title: redis-lettuce-cache (Micronaut Cache on Redis)
summary: How micronaut-redis-lettuce-cache implements Micronaut SyncCache/AsyncCache on Redis - per-cache configuration, key namespacing, serialization, expiry, retries and the pooled variant.
order: 40
sources:
  - redis-lettuce-cache/build.gradle
  - redis-lettuce-cache/src/main/java/io/micronaut/configuration/lettuce/cache/
  - src/main/docs/guide/cache.adoc
---

# redis-lettuce-cache (Micronaut Cache on Redis)

`redis-lettuce-cache` (artifact `io.micronaut.redis:micronaut-redis-lettuce-cache`) plugs Redis into the Micronaut Cache abstraction (`io.micronaut.cache:micronaut-cache-core`, an `api` dependency). Each entry under `redis.caches.<name>` becomes a `SyncCache` bean (with an `AsyncCache` view) that applications use through `@Cacheable`, `@CachePut`, `@CacheInvalidate` or by injecting the cache. It depends on [redis-lettuce-core](core.md) for clients and on `micronaut-retry` (implementation) for optional retries.

## Class inventory

| Class | Role |
|---|---|
| `AbstractRedisCacheConfiguration` | Shared properties: `server`, `key-serializer`, `value-serializer`, `charset`, `expire-after-write`, `expire-after-access`, `expiration-after-write-policy`, `invalidate-scan-count` (default 100), `namespace`, `read-retries`, `insert-retries` |
| `DefaultRedisCacheConfiguration` | `@ConfigurationProperties("redis.cache")` – defaults applied to all caches |
| `RedisCacheConfiguration` | `@EachProperty("redis.caches")` – one per named cache; requires `SyncCache` on the classpath |
| `AbstractRedisCache<C>` | Common logic: serializer resolution, key prefix, expiry policy, retry wrappers, SCAN-based key listing, bulk get/put/invalidate |
| `RedisCache` | `@EachBean(RedisCacheConfiguration)`; one dedicated `byte[]` connection per cache. Active when `redis.pool.enabled` is not `true` |
| `RedisConnectionPoolCache` | `@EachBean(RedisCacheConfiguration)`; borrows connections from a shared pool. Active when `redis.pool.enabled=true` |
| `RedisAsyncConnectionPoolFactory` | Creates the `@Named("redisCacheAsyncPool") AsyncPool<StatefulConnection<byte[],byte[]>>` |
| `expiration.ExpirationAfterWritePolicy` | SPI: `long getExpirationAfterWrite(Object value)` returning TTL in ms |
| `expiration.ConstantExpirationAfterWritePolicy` | Fixed TTL, used when `expire-after-write` is set |

Both cache implementations also require `redis.enabled != false` (`RedisCache.java:52-54`, `RedisConnectionPoolCache.java:55-57`).

## Structure

```mermaid
flowchart LR
  subgraph cfg["Configuration"]
    defcfg["DefaultRedisCacheConfiguration<br/>redis.cache"]
    cachecfg["RedisCacheConfiguration<br/>redis.caches.NAME"]
  end
  subgraph impl["Cache beans"]
    abs["AbstractRedisCache"]
    rc["RedisCache<br/>dedicated connection"]
    rpc["RedisConnectionPoolCache<br/>pooled"]
  end
  pool["RedisAsyncConnectionPoolFactory<br/>redisCacheAsyncPool"]
  util["RedisConnectionUtil<br/>(core)"]
  redis[("Redis")]
  defcfg --> abs
  cachecfg --> abs
  abs --> rc
  abs --> rpc
  rc -->|"openBytesRedisConnection"| util
  rpc --> pool
  pool -->|"findClient"| util
  util --> redis
```

## Resolution rules in AbstractRedisCache

The constructor (`AbstractRedisCache.java:81`) resolves every setting per cache first, then falls back to `redis.cache`:

- **Key prefix**: `namespace:cacheName` if a namespace is configured (a trailing `:` in the namespace is not doubled), else just `cacheName` (`AbstractRedisCache.java:607`).
- **Key serializer**: configured class (looked up or instantiated as a bean), else Micronaut Cache's `DefaultStringKeySerializer(keyPrefix, charset, conversionService)`. A custom key serializer therefore has to include the namespace itself, as the user guide warns.
- **Value serializer**: configured class, else `JdkSerializer` (Java serialization).
- **Expire-after-write**: `expire-after-write` wins and becomes a `ConstantExpirationAfterWritePolicy`; otherwise `expiration-after-write-policy` is treated as a fully qualified class name, loaded with `Class.forName`, and must be an `ExpirationAfterWritePolicy` bean or instantiable class (`AbstractRedisCache.java:573`). Note this setting is only read from the per-cache configuration, not from `redis.cache`.
- **Expire-after-access**: per cache, else default; stored in milliseconds.
- **Retries**: `read-retries` / `insert-retries` (validated `>= 0`). If either is positive, a `RetryOperationsFactory` bean is required, otherwise startup fails with `ConfigurationException("Redis cache retry configuration requires Micronaut Retry support")`. Retries use `RetryPolicy` with `maxAttempts = retries` and zero delay.
- **invalidate-scan-count**: per-cache only, used as the `COUNT` for `SCAN`.

## Redis commands used

| Cache operation | Redis commands |
|---|---|
| `get` | `GET`; plus `PEXPIRE` when expire-after-access is set |
| `get(key, type, supplier)` | `GET`, then on miss the supplier result is written |
| `put` | `PSETEX` when an expiry policy exists, else `SET`; `DEL` if the value serializes to empty |
| `putIfAbsent` | `GET` then `put` (not atomic) |
| `getAll` (public extra) | `MGET`, `PEXPIRE` per hit when expire-after-access is set |
| `putAll` (public extra) | `MSET` or one `PSETEX` per entry when expiring; `DEL` for nulls |
| `invalidate` / `invalidateAllKeys` | `DEL` |
| `invalidateAll` | `SCAN MATCH <prefix>:* COUNT n`, then `DEL`; on a cluster, scans every upstream node (`AbstractRedisCache.java:255`) |

## RedisCache vs RedisConnectionPoolCache

`RedisCache` opens one `ByteArrayCodec` connection per cache via `RedisConnectionUtil.openBytesRedisConnection` using the cache's `server` (or the default `redis.cache.server`) and closes it on `@PreDestroy`. Its `async()` view uses Lettuce async commands directly.

`RedisConnectionPoolCache` acquires a connection from the shared pool for every operation, runs the sync command, releases it in `finally`, and blocks with `join()`. The pool is built by `RedisAsyncConnectionPoolFactory` from `redis.pool` settings; its connections follow the client found for `redis.cache.server` (cluster preferred) and the default configuration's replica/read-from settings. All pooled caches share this one pool, which is closed by each cache's `close()`.

## Non-obvious behaviour

- `putIfAbsent` is a read-then-write and can race with concurrent writers.
- In `RedisCache.RedisAsyncCache`, expire-after-access refresh uses `EXPIRE` with the millisecond value (`RedisCache.java:287`, `RedisCache.java:358`), whereas the sync path uses `PEXPIRE`. `EXPIRE` takes seconds, so the async path sets a much longer TTL than configured.
- In `RedisConnectionPoolCache.putValue`, the object passed to the expiration policy is the serialized `Optional<byte[]>` rather than the original value (`RedisConnectionPoolCache.java:285-295`). A value-dependent `ExpirationAfterWritePolicy` therefore sees a different argument in pooled mode.
- Retries wrap only the Redis call; the supplier in `get(key, type, supplier)` is not retried.

## Configuration example

From `src/main/docs/guide/cache.adoc`:

```yaml
redis:
  uri: redis://localhost
  cache:
    namespace: ${micronaut.application.name}
  caches:
    my-cache:
      expire-after-write: 1h
      read-retries: 2
      insert-retries: 2
```

See [Configuration reference](../configuration.md) for all properties.
