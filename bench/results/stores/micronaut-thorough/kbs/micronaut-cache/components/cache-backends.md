---
title: Cache backends
summary: Comparison of the Caffeine, Ehcache, Hazelcast, Infinispan and NoOp backends plus the management endpoint - activation conditions, config prefixes and dependencies.
order: 30
sources:
  - cache-caffeine/src/main/java/io/micronaut/cache/caffeine/DefaultSyncCache.java
  - cache-ehcache/src/main/java/io/micronaut/cache/ehcache/configuration/EhcacheCacheManagerConfiguration.java
  - cache-hazelcast/src/main/java/io/micronaut/cache/hazelcast/HazelcastFactory.java
  - cache-infinispan/src/main/java/io/micronaut/cache/infinispan/InfinispanHotRodClientConfiguration.java
  - cache-noop/src/main/java/io/micronaut/cache/noop/NoOpCacheManager.java
  - cache-management/src/main/java/io/micronaut/cache/management/CachesEndpoint.java
---

# Cache backends

All implement `CacheManager`/`SyncCache` from [cache-core](cache-core.md). Oracle is described in [cache-oracle](cache-oracle.md).

| Module | Native library | Activation | Config prefix |
|---|---|---|---|
| `cache-caffeine` | Caffeine (`libs.managed.caffeine`) | always when on classpath; `DefaultDynamicCacheManager` unless `micronaut.cache.dynamic=false` | `micronaut.caches.<name>` (`DefaultCacheConfiguration`, `@EachProperty`) |
| `cache-ehcache` | Ehcache + clustered | `ehcache.enabled` not false | `ehcache`, `ehcache.caches.<name>` with `heap`, `offheap`, `disk`, `clustered-dedicated`, `clustered-shared` tiers; `ehcache.cluster.resource-pools` |
| `cache-hazelcast` | Hazelcast | `hazelcast.enabled` not false | `hazelcast` (member), `hazelcast.client` (client) |
| `cache-infinispan` | Infinispan core + Hot Rod client | `infinispan.enabled` not false | `infinispan.client.hotrod` |
| `cache-noop` | none | `noop-cache.enabled=true` | - |

## Notes

- **Caffeine**: also contains `graal/CaffeineFeature` and `CaffeineReflection` for native image, and `CaffeineCacheMetricsBinder` (Micrometer, `micronaut.metrics.binders.cache.enabled`).
- **Hazelcast**: `HazelcastFactory` chooses the instance: a user-supplied `ClientConfig` bean, a `Config` bean, or config-resource conditions (`HazelcastConfigResourceCondition`) for client vs. member. Provides `HazelcastAsyncCache` (native async) and `HazelcastSyncCache`. A recent commit disables cluster join for embedded members in tests.
- **Infinispan**: `InfinispanCacheFactory` builds caches; `MicronautExecutorFactory` supplies Micronaut executors to Hot Rod; has native `InfinispanAsyncCache`.
- **Ehcache**: `EhcacheCacheFactory`; a `CharSequenceSerializer` is provided for clustered storage.
- **cache-management**: `CachesEndpoint` (id `caches`, `defaultEnabled = false`) is active only with `io.micronaut.management.endpoint` configuration. Operations: read all caches, read one by name, read one entry by name and key, delete all, delete one cache, delete one key. Enable via `endpoints.caches.enabled=true` (standard Micronaut endpoint convention; not shown in this repository's code).
