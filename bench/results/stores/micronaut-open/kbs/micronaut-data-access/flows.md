---
title: Flows
summary: End-to-end scenarios across the parts - repository call down to a pooled DataSource, a @Cacheable call served from Redis, and the Oracle-backed cache that reuses Micronaut Data JDBC.
order: 40
sources:
  - micronaut-data/flows.md
  - micronaut-sql/flows.md
  - micronaut-cache/flows.md
  - micronaut-cache/components/cache-oracle.md
  - micronaut-redis/components/redis-lettuce-cache.md
  - micronaut-data/components/transactions-and-connections.md
---

# Flows

Each part documents its own internal flow ([data](../micronaut-data/flows.md), [sql](../micronaut-sql/flows.md), [cache](../micronaut-cache/flows.md)). The scenarios below show where they join.

## 1. Repository method call to a pooled JDBC connection

`micronaut-sql` creates the `DataSource` at startup; `micronaut-data` resolves it by datasource name at call time.

```mermaid
sequenceDiagram
    participant ctx as ApplicationContext
    participant sqlf as micronaut-sql DatasourceFactory
    participant app as Application code
    participant adv as DataIntroductionAdvice
    participant reg as DefaultRepositoryOperationsRegistry
    participant ops as JdbcRepositoryOperations
    participant db as Database
    ctx->>sqlf: bind datasources.NAME and create DataSource bean
    app->>adv: repository.findByName
    adv->>reg: provide operations by datasource name
    reg-->>adv: JDBC operations bean
    adv->>ops: execute precomputed query
    ops->>db: SQL over pooled connection
    db-->>app: rows mapped to entities
```

- The SQL text was computed at compile time by `data-processor`; the runtime only executes it ([data › Flows](../micronaut-data/flows.md)).
- Pool creation, credential refresh and shutdown order are in [sql › Flows](../micronaut-sql/flows.md). On shutdown the `SessionFactory` is closed before the pool.
- Transactions: `@Transactional` goes through `data-tx` / `data-connection`; the JDBC variants use `micronaut-jdbc` ([data › Transactions and connections](../micronaut-data/components/transactions-and-connections.md)). The same `data-tx` is what jOOQ/JDBI modules in `micronaut-sql` optionally adapt to. How the data operations class obtains the connection internally was not traced in the sources.

## 2. @Cacheable call backed by Redis

```mermaid
sequenceDiagram
    participant caller as Caller
    participant icp as CacheInterceptor (cache-core)
    participant mgr as CacheManager
    participant rc as RedisCache (redis-lettuce-cache)
    participant redis as Redis server
    caller->>icp: invoke annotated method
    icp->>mgr: getCache(name)
    mgr-->>icp: RedisCache for redis.caches.name
    icp->>rc: get(key)
    rc->>redis: GET serialized key
    alt hit
        redis-->>caller: cached value
    else miss
        icp->>caller: proceed to method body
        icp->>rc: put(key, result)
        rc->>redis: SET with expiry policy
    end
```

`micronaut-cache` owns the interception and key generation; `micronaut-redis` supplies the storage behind the `CacheManager`/`SyncCache`/`AsyncCache` contracts, configured under `redis.caches.<name>` (server, serializers, TTL, retries). That the `CacheManager` returns the Redis cache for a name follows from the shared SPI; the exact selection between multiple backends is not described in the sources. Hit/miss logic: [cache › Flows](../micronaut-cache/flows.md), [redis-lettuce-cache](../micronaut-redis/components/redis-lettuce-cache.md).

## 3. Oracle-backed cache reusing Micronaut Data

```mermaid
sequenceDiagram
    participant icp as CacheInterceptor
    participant oc as OracleSyncCache (cache-oracle)
    participant repo as OracleCacheEntryRepository (Micronaut Data JDBC)
    participant ora as Oracle database
    icp->>oc: get or put
    oc->>repo: query MN_CACHE_ENTRY
    repo->>ora: SQL via datasource
    Note over ora: PL/SQL procedures and DBMS_SCHEDULER jobs handle expiry and eviction
```

At `ApplicationStartupEvent` the schema is created through Flyway if present, otherwise by `OracleCacheSchemaExecutor` ([cache-oracle](../micronaut-cache/components/cache-oracle.md)). This is the only place where a caching part calls the persistence part.

## 4. Operator clears a cache

`DELETE /caches/{name}` reaches `CachesEndpoint`, which calls `async().invalidateAll()` on the cache from the `CacheManager` ([cache › Flows](../micronaut-cache/flows.md)). The endpoint is off by default (`defaultEnabled=false`).
