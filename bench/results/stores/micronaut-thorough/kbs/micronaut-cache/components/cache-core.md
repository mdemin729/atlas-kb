---
title: cache-core
summary: The cache-core module - cache API, annotations, CacheInterceptor, key generators, error handlers, JCache bridge and discovery-client caching.
order: 20
sources:
  - cache-core/src/main/java/io/micronaut/cache/interceptor/CacheInterceptor.java
  - cache-core/src/main/java/io/micronaut/cache/CacheConfiguration.java
  - cache-core/src/main/java/io/micronaut/cache/annotation/Cacheable.java
  - cache-core/src/main/java/io/micronaut/cache/jcache/JCacheManager.java
  - cache-core/src/main/java/io/micronaut/cache/discovery/DiscoveryClientCacheConfiguration.java
---

# cache-core

Foundation module. Every backend and the management endpoint depend on it. `api` dependencies: `micronaut-aop`, `micronaut-http`, `micronaut-inject`; `implementation`: Reactor (`cache-core/build.gradle`).

## Public surface (package `io.micronaut.cache`)

| Type | Role |
|---|---|
| `Cache<C>`, `SyncCache<C>`, `AsyncCache<C>` | Cache contracts; `SyncCache.async()` returns an `AsyncCache`; `getCacheInfo()` feeds the management endpoint. |
| `CacheManager<C>` | `getCacheNames()` and `getCache(name)` (throws `ConfigurationException` for unknown names). |
| `DynamicCacheManager<C>` | Creates caches on demand. |
| `CacheConfiguration` | Base config, prefix `micronaut.caches`; options include initial capacity, maximum size/weight, expire-after-write/access, `recordStats`, `testMode`, charset. |
| `AbstractMapBasedSyncCache`, `DelegatingAsyncCache`, `DelegatingAsyncBlockingCache` | Helpers for backend authors. |
| `CacheErrorHandler`, `AsyncCacheErrorHandler`, `DefaultCacheErrorHandler` | Pluggable handling of cache failures during interception. |

## Annotations (`io.micronaut.cache.annotation`)

`@Cacheable`, `@CachePut`, `@CacheInvalidate`, `@CacheConfig`, meta-annotation `@CacheAnnotation`. `@Cacheable` members: `cacheNames`/`value`, `parameters` (limit key parameters), `keyGenerator`, `atomic` (uses `SyncCache.get(key, type, supplier)`; only the first cache name), and `condition` (evaluated expression, since 4.2.0).

## Interceptor and keys

- `CacheInterceptor` caches per-`ExecutableMethod` operation metadata in a `ConcurrentHashMap` and uses the `TaskExecutors.IO` executor.
- Key generators: `DefaultCacheKeyGenerator` (builds a `ParametersKey`), `KotlinSuspendFunCacheKeyGenerator` (for Kotlin `suspend` functions); custom ones via `CacheKeyGenerator`.
- `DefaultStringKeySerializer` in `serialize` converts keys to strings for backends that need it.

## Optional integrations

- `jcache`: `JCacheManager`/`JCacheSyncCache` expose Micronaut caches as `javax.cache` when the JCache API is on the classpath and the property `JCacheManager.JCACHE_ENABLED` is true (default true); `JCacheMetricsBinder` binds Micrometer metrics (disable with `micronaut.metrics.binders.cache.enabled=false`).
- `discovery`: `CachingCompositeDiscoveryClient` caches service-discovery lookups when `io.micronaut.discovery.client` configuration is present and `micronaut.caches.discovery-client.enabled` is not false.
- `exceptions`: `CacheSystemException`.

See [flows](flows.md) and [architecture](../architecture.md).
