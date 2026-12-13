---
title: Caffeine provider
summary: The cache-caffeine module - default in-memory provider; how micronaut.caches.* config becomes Caffeine caches, dynamic caches, weighers/removal listeners, metrics binding and the GraalVM native-image feature.
order: 40
sources:
  - cache-caffeine/build.gradle
  - cache-caffeine/src/main/java/io/micronaut/cache/caffeine/DefaultSyncCache.java
  - cache-caffeine/src/main/java/io/micronaut/cache/caffeine/DefaultCacheConfiguration.java
  - cache-caffeine/src/main/java/io/micronaut/cache/caffeine/DefaultDynamicCacheManager.java
  - cache-caffeine/src/main/java/io/micronaut/cache/caffeine/configuration/CaffeineCacheConfiguration.java
  - cache-caffeine/src/main/java/io/micronaut/cache/caffeine/metrics/CaffeineCacheMetricsBinder.java
  - cache-caffeine/src/main/java/io/micronaut/cache/caffeine/graal/CaffeineFeature.java
---

# Caffeine provider

`cache-caffeine` (artifact `io.micronaut.cache:micronaut-cache-caffeine`) is the in-process, non-blocking provider built on `com.github.ben-manes.caffeine:caffeine` (managed version `3.3.0` in `gradle/libs.versions.toml`). It exposes Caffeine as an `api` dependency together with `micronaut-cache-core`. It talks to no external system.

## Beans

| Bean | File | Activation |
|---|---|---|
| `DefaultCacheConfiguration` | `cache-caffeine/src/main/java/io/micronaut/cache/caffeine/DefaultCacheConfiguration.java` | `@EachProperty("micronaut.caches")` - one per configured cache name |
| `DefaultSyncCache` | `cache-caffeine/src/main/java/io/micronaut/cache/caffeine/DefaultSyncCache.java` | `@EachBean(CacheConfiguration.class)` - one per **any** `CacheConfiguration` bean, including `DiscoveryClientCacheConfiguration` from core |
| `DefaultDynamicCacheManager` | `cache-caffeine/src/main/java/io/micronaut/cache/caffeine/DefaultDynamicCacheManager.java` | `@Singleton`, only if no other `DynamicCacheManager` and `micronaut.cache.dynamic` is not `false` |
| `CaffeineCacheMetricsBinder` | `cache-caffeine/src/main/java/io/micronaut/cache/caffeine/metrics/CaffeineCacheMetricsBinder.java` | `@RequiresMetrics` and `micronaut.metrics.binders.cache.enabled` not `false` |
| `CaffeineFeature` | `cache-caffeine/src/main/java/io/micronaut/cache/caffeine/graal/CaffeineFeature.java` | GraalVM build-time `Feature`, registered via `cache-caffeine/src/main/resources/META-INF/native-image/io.micronaut.cache/micronaut-cache-caffeine/native-image.properties` |

## Configuration

Keys under `micronaut.caches.<name>.*` come from `CacheConfiguration` plus `CaffeineCacheConfiguration`:

| Key | Effect in `DefaultSyncCache.buildCache` |
|---|---|
| `expire-after-access`, `expire-after-write` | `Caffeine.expireAfterAccess/Write` in milliseconds |
| `initial-capacity` | `initialCapacity` |
| `maximum-size` | `maximumSize` |
| `maximum-weight` | `maximumWeight` plus a `Weigher` bean (see below) |
| `listen-to-removals` / `listen-to-evictions` | Wire a `RemovalListener` bean as `removalListener` / `evictionListener` |
| `record-stats` | `recordStats()` - required for stats in `CacheInfo` and metrics |
| `test-mode` | `executor(Runnable::run)` so maintenance runs on the calling thread |

### Weigher and removal listener lookup

For `maximum-weight`, `findWeigher` looks for a `com.github.benmanes.caffeine.cache.Weigher` bean qualified by the cache name, then any `Weigher` bean, then `Weigher.singletonWeigher()`. `findRemovalListener` uses the same name-then-any lookup for `RemovalListener`; if none is found, the listen flags have no effect.

## Behaviour notes

- `async()` is not overridden and `getExecutorService()` returns null, so the async view is `DelegatingAsyncBlockingCache`: operations run on the calling thread.
- `put(key, null)` invalidates the key.
- `get(key, type, supplier)` uses `cache.get(key, mappingFunction)` (atomic per key) and throws `IllegalArgumentException` if the supplied value cannot be converted to the required type.
- `getCacheInfo()` publishes `implementationClass` and a `caffeine` map: `estimatedSize`, `maximumSize`, `maximumWeight`, `weightedSize`, `expireAfterAccess`, `expireAfterWrite`, `recordingStats`, and `stats` (`requestCount`, `hitCount`, `hitRate`, `missCount`, `missRate`, `evictionCount`, `evictionWeight`) when stats are recorded. This is what the [management endpoint](management-and-noop.md) returns.

## Dynamic caches

When `@Cacheable("foo")` refers to a name that has no `micronaut.caches.foo` entry, `DefaultCacheManager` asks `DefaultDynamicCacheManager`, which creates a `DefaultSyncCache` with a default `DefaultCacheConfiguration` (unbounded, no expiry). Set `micronaut.cache.dynamic=false` to make unknown names fail with `ConfigurationException`.

## Metrics

`CaffeineCacheMetricsBinder` is a `BeanCreatedEventListener<Cache<?>>`: whenever a `Cache` bean whose native cache is a Caffeine cache is created, it calls Micrometer's `CaffeineCacheMetrics.monitor(registry, nativeCache, cacheName, [])`. Caches created dynamically are not beans, so they are not bound by this listener (inferred from the listener type; not tested here).

## Native image

Caffeine picks generated node/cache classes (for example `SSLA`, `PSW`) by name at run time. `CaffeineFeature` calls `CaffeineReflection.register(...)` in `beforeAnalysis` to register all of them for reflection, since the needed subset is only known from runtime configuration. `test-suite-caffeine-native` exercises this in CI (see [Development](../development.md)).
