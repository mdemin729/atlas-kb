---
title: Runtime flows
summary: Sequence diagrams for the main runtime scenarios - synchronous @Cacheable hit/miss, reactive @Cacheable on an async provider, @CacheInvalidate/@CachePut writes, Oracle fail-open reads and Oracle schema initialization at startup.
order: 90
sources:
  - cache-core/src/main/java/io/micronaut/cache/interceptor/CacheInterceptor.java
  - cache-core/src/main/java/io/micronaut/cache/DefaultCacheManager.java
  - cache-hazelcast/src/main/java/io/micronaut/cache/hazelcast/HazelcastAsyncCache.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/OracleSyncCache.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/schema/OracleCacheSchemaExecutor.java
---

# Runtime flows

All flows run inside the host application's process. Component details are in [Cache core](components/cache-core.md) and the provider pages.

## 1. Synchronous `@Cacheable` (non-atomic)

```mermaid
sequenceDiagram
    participant caller as Caller
    participant icpt as CacheInterceptor
    participant mgr as DefaultCacheManager
    participant cache as SyncCache e.g. DefaultSyncCache
    participant target as Target method

    caller->>icpt: invoke annotated method
    icpt->>icpt: getCacheOperation and key from CacheKeyGenerator
    loop each cache name in order
        icpt->>mgr: getCache(name)
        mgr-->>icpt: SyncCache (DynamicCacheManager if unknown)
        icpt->>cache: get(key, returnType)
    end
    alt hit in some cache
        cache-->>icpt: Optional with value
    else miss in all caches
        icpt->>target: proceed()
        target-->>icpt: result
        icpt->>cache: put(key, result) in every cache name, invalidate if null
    end
    icpt->>icpt: run CachePut and CacheInvalidate operations
    icpt-->>caller: value, rewrapped in Optional if needed
```

Read errors go to `CacheErrorHandler.handleLoadError`; if it returns `false` the next cache name is tried and eventually the method is called. With `atomic = true` the interceptor instead calls `SyncCache.get(key, type, supplier)` on the first cache only, and exceptions from the method are unwrapped from `ValueSupplierException`.

## 2. Reactive `@Cacheable` returning `Mono` on Hazelcast

```mermaid
sequenceDiagram
    participant caller as Subscriber
    participant icpt as CacheInterceptor
    participant async as HazelcastAsyncCache
    participant imap as Hazelcast IMap
    participant target as Target publisher

    caller->>icpt: invoke method returning Mono
    icpt-->>caller: deferred caching Mono
    caller->>icpt: subscribe
    icpt->>async: get(key, type)
    async->>imap: getAsync(key)
    imap-->>async: value or null, completed on IO executor
    alt value present
        async-->>icpt: Optional with value
        icpt-->>caller: onNext cached value
    else absent
        icpt->>target: subscribe to original publisher
        target-->>icpt: item
        icpt->>async: put(key, item)
        async->>imap: async put
        icpt-->>caller: onNext item
    end
```

Nothing touches the cache until subscription (`Mono.defer`). For multi-value publishers (`Flux`) the interceptor collects all items into a `List` and caches the list under one key. An empty publisher invalidates the key.

## 3. Write operations: `@CachePut` and `@CacheInvalidate`

```mermaid
sequenceDiagram
    participant caller as Caller
    participant icpt as CacheInterceptor
    participant io as IO executor
    participant cache as SyncCache
    participant handler as AsyncCacheErrorHandler

    caller->>icpt: invoke method with CachePut and CacheInvalidate
    icpt->>icpt: proceed and capture result
    icpt->>icpt: filter operations whose condition is false
    alt async is false
        icpt->>cache: put(key, result) or invalidate(key) or invalidateAll()
        cache-->>icpt: error goes to CacheErrorHandler, rethrow by default
    else async is true
        icpt->>io: submit write task
        io->>cache: put or invalidate via async view
        cache-->>handler: on error log and swallow
    end
    icpt-->>caller: result
```

Keys for put/invalidate are generated from the operation's own `parameters` and `keyGenerator`, which may differ from the `@Cacheable` key. Void methods skip `@CachePut` entirely (`CacheOperation` sets `putOperations` to null when `isVoid`).

## 4. Oracle read with fail-open

```mermaid
sequenceDiagram
    participant icpt as CacheInterceptor
    participant cache as OracleSyncCache
    participant repo as OracleCacheEntryRepository
    participant db as Oracle Database

    icpt->>cache: get(key, type)
    cache->>cache: shouldBypassCache, within retry window
    alt bypassing
        cache-->>icpt: empty, unavailable
    else normal
        cache->>cache: OracleKeySerializer SHA-256 of OSON key
        cache->>repo: findById(cacheName, keyHash)
        repo->>db: SELECT from MN_CACHE_ENTRY
        alt repository throws and failOpen
            cache->>cache: unavailableUntil = now + retry interval
            cache-->>icpt: empty, unavailable
        else row expired
            cache->>repo: delete(id)
            cache-->>icpt: empty, miss
        else row found
            cache->>repo: update(id, lastAccessAt, nextExpiry)
            cache-->>icpt: decoded value, hit
        end
    end
```

On an empty result the interceptor calls the target method and then `put`, which itself is skipped while the circuit is open. With `fail-open: false` the repository exception reaches the interceptor's `CacheErrorHandler` instead.

## 5. Oracle schema initialization at startup

```mermaid
sequenceDiagram
    participant ctx as ApplicationContext
    participant init as OracleCacheSchemaInitializer
    participant exec as OracleCacheSchemaExecutor
    participant fly as OracleCacheFlywaySchemaMigrator
    participant db as Oracle Database

    ctx->>init: ApplicationStartupEvent
    init->>exec: initializeSchemaNow, once per process
    exec->>exec: find DataSource bean named by micronaut.oracle.cache.datasource
    exec->>exec: read datasources.name.url username password
    exec->>db: check FLYWAY_SCHEMA_HISTORY_PREFIX and existing objects
    exec->>fly: migrate(settings, prefix, baselineOnMigrate)
    fly->>db: Flyway migrate V1 with cachePrefix placeholder
    loop each OracleCacheConfiguration
        exec->>db: call PREFIX_CACHE_UPSERT_CONFIG
        exec->>db: call PREFIX_CACHE_REGISTER_CLEANUP_JOB
    end
```

The initializer exists only when Flyway is on the classpath. Failure raises `IllegalStateException` and resets the once-only flag. After registration, Oracle's `DBMS_SCHEDULER` runs `PREFIX_CACHE_CLEANUP_CACHE` periodically, independent of the application (see [Data model](data-model.md)).
