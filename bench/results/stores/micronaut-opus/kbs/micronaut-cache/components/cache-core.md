---
title: Cache core
summary: The cache-core module - @Cacheable/@CachePut/@CacheInvalidate semantics, CacheInterceptor behaviour per return type, the SyncCache/AsyncCache/CacheManager SPI, key generation, error handlers, JCache and discovery-client caching.
order: 30
sources:
  - cache-core/src/main/java/io/micronaut/cache/interceptor/CacheInterceptor.java
  - cache-core/src/main/java/io/micronaut/cache/DefaultCacheManager.java
  - cache-core/src/main/java/io/micronaut/cache/SyncCache.java
  - cache-core/src/main/java/io/micronaut/cache/CacheConfiguration.java
  - cache-core/src/main/java/io/micronaut/cache/CacheErrorHandler.java
  - cache-core/src/main/java/io/micronaut/cache/AsyncCacheErrorHandler.java
  - cache-core/src/main/java/io/micronaut/cache/annotation/Cacheable.java
  - cache-core/src/main/java/io/micronaut/cache/interceptor/DefaultCacheKeyGenerator.java
  - cache-core/src/main/java/io/micronaut/cache/jcache/JCacheManager.java
  - cache-core/src/main/java/io/micronaut/cache/discovery/CachingCompositeDiscoveryClient.java
  - cache-core/src/main/java/io/micronaut/cache/discovery/DiscoveryClientCacheConfiguration.java
---

# Cache core

`cache-core` (artifact `io.micronaut.cache:micronaut-cache-core`) defines the caching programming model and the provider SPI. It has `api` dependencies on `micronaut-aop`, `micronaut-http` and `micronaut-inject`, uses Reactor internally, and has `compileOnly` access to Micrometer, `micronaut-management` and `javax.cache:cache-api` (`cache-core/build.gradle`). It contains no storage of its own.

## Public surface

| Package | Types | Purpose |
|---|---|---|
| `io.micronaut.cache.annotation` | `@Cacheable`, `@CachePut`, `@CacheInvalidate`, `@CacheConfig`, `@PutOperations`, `@InvalidateOperations`, `@CacheAnnotation` | Declarative caching on beans |
| `io.micronaut.cache` | `Cache`, `SyncCache`, `AsyncCache`, `CacheManager`, `DynamicCacheManager`, `CacheInfo`, `CacheConfiguration`, `AbstractMapBasedSyncCache`, `DelegatingAsyncCache`, `DelegatingAsyncBlockingCache` | Provider SPI and base classes |
| `io.micronaut.cache` | `CacheErrorHandler`, `DefaultCacheErrorHandler`, `AsyncCacheErrorHandler` | Error policy |
| `io.micronaut.cache.interceptor` | `CacheInterceptor`, `CacheKeyGenerator`, `DefaultCacheKeyGenerator`, `ParametersKey`, `KotlinSuspendFunCacheKeyGenerator` (deprecated) | AOP implementation and keys |
| `io.micronaut.cache.jcache` | `JCacheManager`, `JCacheSyncCache`, `metrics.JCacheMetricsBinder` | JSR-107 adapter |
| `io.micronaut.cache.discovery` | `CachingCompositeDiscoveryClient`, `DiscoveryClientCacheConfiguration` | Caches service-discovery lookups |
| `io.micronaut.cache.serialize` | `DefaultStringKeySerializer` | `cacheName:key` string key serializer for providers that need byte keys |

## Annotations

`@Cacheable` (`cache-core/src/main/java/io/micronaut/cache/annotation/Cacheable.java`) members:

| Member | Meaning |
|---|---|
| `value` / `cacheNames` | Cache names (aliases of `@CacheConfig.cacheNames`) |
| `parameters` | Restrict key generation to the named method parameters |
| `keyGenerator` | `CacheKeyGenerator` class, default `DefaultCacheKeyGenerator` |
| `atomic` | Use `SyncCache.get(key, type, supplier)`; only the first cache name is used |
| `condition` | Evaluated expression; when false the cache is bypassed (since 4.2.0) |

`@CachePut` and `@CacheInvalidate` additionally support `async` (perform the write on the IO executor and swallow errors through `AsyncCacheErrorHandler`); `@CacheInvalidate` supports `all` (invalidate whole caches). Both can be repeated; conditions on them are evaluated per invocation by `CacheOperation.filter` in `CacheInterceptor`. `@CacheConfig` on a type supplies default cache names and key generator.

## CacheInterceptor

`CacheInterceptor` (`cache-core/src/main/java/io/micronaut/cache/interceptor/CacheInterceptor.java:73`) is an `@InterceptorBean(CacheAnnotation.class)` at `InterceptPhase.CACHE`. It depends on `CacheManager`, the default `CacheErrorHandler`, `AsyncCacheErrorHandler`, the `TaskExecutors.IO` executor and the `BeanContext`. Per `ExecutableMethod` it builds and memoises a `CacheOperation` holding default cache names, the resolved key generator, and the put/invalidate annotation lists.

It dispatches on the intercepted method's result type:

| Result type | Read path | Writes (`@CachePut` / `@CacheInvalidate`) |
|---|---|---|
| Synchronous (`interceptSync`, line 383) | Non-atomic: tries each cache name in order via `SyncCache.get(key, type)`; on miss proceeds and puts into **all** names. Atomic: `SyncCache.get(key, type, supplier)` on the first name | Executed after the method; `async=true` submits to the IO executor |
| `CompletionStage` (`interceptAsCompletableFuture`, line 475) | `AsyncCache.get` on the first cache name; on miss chains the original future and puts the result | Chained with `thenCompose`; `async=true` uses `whenCompleteAsync` on the IO executor |
| Reactive `Publisher`, single (`interceptSingle`) | `Mono` reading the async cache, falling back to the method publisher | Added as `flatMap` / `doOnNext` stages |
| Reactive `Publisher`, multi (`interceptMulti`) | Whole stream is collected to a `List`, the list is cached under one key | Applied after `collectList` / on completion |

Non-obvious behaviours:

- A `null` (or empty `Optional` / empty publisher) result **invalidates** the key instead of storing null. Methods returning `Optional` are unwrapped before caching and rewrapped on return.
- Only the first cache name is read for async/reactive methods; the sync non-atomic path reads all names.
- If a method is `@Cacheable` but no cache name resolves, a warning is logged and reads are skipped.
- For Kotlin suspend functions the trailing continuation parameter is dropped when building the key (`resolveParams`), which is why `KotlinSuspendFunCacheKeyGenerator` is deprecated.
- Error callbacks for async operations are run on the IO executor and block on their result (`exceptionallyAsync`).

## Key generation

`DefaultCacheKeyGenerator` returns `ParametersKey.ZERO_ARG_KEY` for no parameters, the parameter itself for one non-array parameter, otherwise a `ParametersKey` wrapping all values. It ignores the method, so two methods sharing a cache with the same argument shapes can collide (documented in the class Javadoc). Custom generators are resolved as beans first, otherwise instantiated reflectively (`resolveKeyGenerator`).

## CacheManager resolution

```mermaid
flowchart TD
    req["CacheManager.getCache(name)"]
    which{"Which CacheManager bean?"}
    noop["NoOpCacheManager<br/>noop-cache.enabled=true"]
    jcache["JCacheManager<br/>javax.cache.CacheManager bean present"]
    def["DefaultCacheManager"]
    map{"name in SyncCache bean map?"}
    dyn{"DynamicCacheManager bean?"}
    ret["return SyncCache"]
    err["ConfigurationException<br/>No cache configured for name"]

    req --> which
    which --> noop
    which --> jcache
    which --> def
    def --> map
    map -->|"yes"| ret
    map -->|"no"| dyn
    dyn -->|"yes, create and memoise"| ret
    dyn -->|"no"| err
```

`DefaultCacheManager` is `@Singleton @Primary`; both `JCacheManager` and `NoOpCacheManager` declare `@Replaces(DefaultCacheManager.class)` and `@Primary`.

## Base configuration

`CacheConfiguration` (`cache-core/src/main/java/io/micronaut/cache/CacheConfiguration.java`) defines `PREFIX = "micronaut.caches"` and common settings that providers extend: `initial-capacity`, `maximum-size`, `maximum-weight`, `expire-after-write`, `expire-after-access`, `record-stats` (default `false`), `test-mode` (default `false`), `charset` (defaults to the application charset). It is not itself a bean; provider subclasses add `@EachProperty(CacheConfiguration.PREFIX)`.

## Error handling

`CacheErrorHandler` methods (`handleLoadError`, `handlePutError`, two `handleInvalidateError` overloads) return `true` to rethrow. `DefaultCacheErrorHandler` is the `@Primary` implementation with all defaults (rethrow). `AsyncCacheErrorHandler` (`@Named("async")`) logs and returns `false` for put/invalidate errors. Applications customise behaviour by replacing `DefaultCacheErrorHandler`.

## JCache adapter

`JCacheManager` activates when the package's `@Requires(classes = javax.cache.CacheManager)` is met, a `javax.cache.CacheManager` bean exists, and `micronaut.jcache.enabled` is not `false` (default `true`). It wraps each `javax.cache.Cache` in `JCacheSyncCache` using the IO executor. `JCacheMetricsBinder` registers `JCacheMetrics` for every cache of the JCache manager when metrics are enabled and `micronaut.metrics.binders.cache.enabled` is not `false`. The JCache provider itself is not supplied by this repository.

## Discovery-client cache

When `micronaut-discovery-client` is present (`@Requires(configuration = "io.micronaut.discovery.client")` in `discovery/package-info.java`), `CachingCompositeDiscoveryClient` replaces `DefaultCompositeDiscoveryClient` and caches `getInstances` / `getServiceIds` in the cache named `discovery-client`. Its configuration (`micronaut.caches.discovery-client.*`) defaults to 30 s expire-after-write/access and initial capacity 5; disable with `micronaut.caches.discovery-client.enabled=false`. A provider (normally Caffeine) must supply the actual cache bean for that configuration.
