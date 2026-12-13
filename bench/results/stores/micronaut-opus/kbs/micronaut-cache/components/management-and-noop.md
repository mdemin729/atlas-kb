---
title: Management endpoint and no-op cache
summary: The cache-management module's caches endpoint (GET/DELETE /caches, /caches/{name}, /caches/{name}/{key}) and the cache-noop module that disables caching via noop-cache.enabled.
order: 80
sources:
  - cache-management/build.gradle
  - cache-management/src/main/java/io/micronaut/cache/management/CachesEndpoint.java
  - cache-management/src/main/java/io/micronaut/cache/management/package-info.java
  - cache-noop/src/main/java/io/micronaut/cache/noop/NoOpCacheManager.java
  - cache-noop/src/main/java/io/micronaut/cache/noop/NoOpSyncCache.java
  - src/main/docs/guide/endpoint.adoc
---

# Management endpoint and no-op cache

## Caches endpoint (`cache-management`)

`cache-management` (artifact `io.micronaut.cache:micronaut-cache-management`) contributes one Micronaut management endpoint, `CachesEndpoint` (`cache-management/src/main/java/io/micronaut/cache/management/CachesEndpoint.java`), annotated `@Endpoint(id = "caches", defaultEnabled = false)`. The package requires the `io.micronaut.management.endpoint` configuration (`package-info.java`), and the module has an `api` dependency on `micronaut-management` plus `micronaut-validation` for `@NotBlank` selectors.

### Enabling

The endpoint is off by default. Enable with `endpoints.caches.enabled=true`; `endpoints.caches.sensitive` controls whether it requires authentication (standard Micronaut endpoint settings, see `src/main/docs/guide/endpoint.adoc`). Routes are mounted under the application's management endpoint base path; `/caches` below assumes the default.

### Operations

| HTTP | Path | Method | Returns |
|---|---|---|---|
| GET | `/caches` | `getCaches()` | `{"caches": {<name>: <CacheInfo.get()>}}` for every name in `CacheManager.getCacheNames()` |
| GET | `/caches/{name}` | `getCache(name)` | The `CacheInfo` map of one cache; empty (404) on error |
| GET | `/caches/{name}/{key}` | `getCacheEntry(name, key)` | `{"key": key, "value": value}`; empty if missing or on error |
| DELETE | `/caches` | `invalidateCaches()` | `true` if every cache's `invalidateAll` succeeded, `false` on error |
| DELETE | `/caches/{name}` | `invalidateCache(name)` | `invalidateAll` result |
| DELETE | `/caches/{name}/{key}` | `invalidateCacheKey(name, key)` | `invalidate(key)` result |

Behaviour worth knowing:

- All operations go through the injected `CacheManager<Object>` and the cache's `async()` view, so they work with any provider.
- `{key}` is always a `String`; entries cached under non-string keys (for example `ParametersKey` or numeric arguments) cannot be looked up or invalidated individually. The guide notes this for DELETE.
- `getCaches()` only lists names known to the manager. With `DefaultCacheManager` that means configured caches plus dynamic caches already created; `NoOpCacheManager` lists caches requested so far.
- The content of each cache's info map is provider-specific (see `getCacheInfo()` in [Caffeine provider](caffeine.md) and [Oracle provider](oracle.md)).

The guide's "Customization" section refers to `CacheDataCollector` / `CacheData` classes in `io.micronaut.management.endpoint.caches`; no such classes exist in this repository, so that text appears to be outdated.

## No-op cache (`cache-noop`)

`cache-noop` (artifact `io.micronaut.cache:micronaut-cache-noop`) lets an application keep its caching annotations but turn caching off.

- `NoOpCacheManager` (`cache-noop/src/main/java/io/micronaut/cache/noop/NoOpCacheManager.java`) is `@Primary`, `@Replaces(DefaultCacheManager.class)` and active only when `noop-cache.enabled=true`.
- `getCache(name)` lazily creates and memoises a `NoOpSyncCache` for any name, so unknown names never fail.
- `NoOpSyncCache` never stores anything: `get` returns empty, `get(key, type, supplier)` returns `supplier.get()`, `put` and `invalidate*` do nothing, and `putIfAbsent(key, value)` returns `Optional.of(value)`.

Typical use is a test or environment-specific configuration that sets `noop-cache.enabled: true` while the regular provider module stays on the classpath.
