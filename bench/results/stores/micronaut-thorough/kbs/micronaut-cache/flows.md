---
title: Runtime flows
summary: How an annotated method call is intercepted, cached and invalidated, and how the management endpoint reads and clears caches.
order: 50
sources:
  - cache-core/src/main/java/io/micronaut/cache/interceptor/CacheInterceptor.java
  - cache-management/src/main/java/io/micronaut/cache/management/CachesEndpoint.java
---

# Runtime flows

## Cacheable method call

`CacheInterceptor.intercept` wraps `InterceptedMethod` and branches on `resultType()`: `COMPLETION_STAGE`, `PUBLISHER` (single via `Mono`, multi via `Flux`), or `SYNCHRONOUS`. For publishers, a cacheable operation uses `AsyncCache`; if the `condition` expression is false it skips the cache but still runs write operations (`@CachePut`/`@CacheInvalidate`) if present.

```mermaid
sequenceDiagram
    participant caller as Caller
    participant icp as CacheInterceptor
    participant mgr as CacheManager
    participant cache as SyncCache or AsyncCache
    participant target as Annotated method
    caller->>icp: invoke method
    icp->>mgr: getCache(cacheName)
    icp->>icp: generate key via CacheKeyGenerator
    icp->>cache: get(key, type)
    alt cache hit
        cache-->>icp: value
        icp-->>caller: cached value
    else miss
        icp->>target: proceed
        target-->>icp: result
        icp->>cache: put(key, result)
        icp-->>caller: result
    end
```

Cache failures are routed to `CacheErrorHandler` / `AsyncCacheErrorHandler` rather than failing the call by default (see `DefaultCacheErrorHandler`).

## Management endpoint

```mermaid
sequenceDiagram
    participant op as Operator
    participant ep as CachesEndpoint
    participant mgr as CacheManager
    participant cache as SyncCache
    op->>ep: GET caches
    ep->>mgr: getCacheNames
    ep->>cache: getCacheInfo for each
    ep-->>op: map of cache name to info
    op->>ep: DELETE caches/name
    ep->>cache: async().invalidateAll()
    ep-->>op: true or false
```

Errors in the endpoint resolve to empty (reads) or `false` (deletes).
