---
title: Cross-part flows
summary: End-to-end scenarios that cross part boundaries, which are a repository call over a micronaut-sql DataSource, an annotated call served by the Redis cache, and the Oracle-backed cache.
order: 40
sources:
  - micronaut-data/architecture.md
  - micronaut-data/flows.md
  - micronaut-data/interfaces.md
  - micronaut-sql/architecture.md
  - micronaut-sql/components/hibernate.md
  - micronaut-cache/flows.md
  - micronaut-cache/architecture.md
  - micronaut-redis/architecture.md
  - micronaut-redis/interfaces.md
---

# Cross-part flows

For the single-part internals see [micronaut-data › Flows](../micronaut-data/flows.md), [micronaut-sql › Runtime flows](../micronaut-sql/flows.md) and [micronaut-cache › Runtime flows](../micronaut-cache/flows.md).

## 1. Repository call over a micronaut-sql DataSource

Query text is computed at compile time by `data-processor`. At run time `DataIntroductionAdvice` picks a `DataInterceptor`, which executes the stored query through the backend `RepositoryOperations`. The JDBC backend finds its `DataSource` by name. That bean was built by a pool module of micronaut-sql from `datasources.<name>`.

```mermaid
sequenceDiagram
    participant app as Application
    participant adv as DataIntroductionAdvice (micronaut-data)
    participant ops as JdbcRepositoryOperations (data-jdbc)
    participant ds as DataSource (micronaut-sql pool)
    participant db as Database
    app->>adv: repository.findById
    adv->>ops: execute stored query
    ops->>ds: get connection (transaction-aware)
    ds->>db: SQL
    db-->>ops: rows
    ops-->>app: entity
```

Supporting facts: backend chosen by `@JdbcRepository`, operations looked up by datasource name ([data › Architecture](../micronaut-data/architecture.md)); one `DataSource` per `datasources.<name>`, `default` primary ([sql › Architecture](../micronaut-sql/architecture.md)). The exact connection hand-off between `data-jdbc` and the pool bean is not traced here; read [data › Transactions and connections](../micronaut-data/components/transactions-and-connections.md).

## 2. Hibernate session joined to a Micronaut Data transaction

micronaut-sql produces an AOP-introduced `Session` whose calls delegate to `sessionFactory.getCurrentSession()`. Transaction management itself comes from `micronaut-data-tx-hibernate` ([sql › Hibernate](../micronaut-sql/components/hibernate.md)). So a `@Transactional` boundary, owned by micronaut-data, decides when the session opens and closes, while the `SessionFactory` per datasource belongs to micronaut-sql. jOOQ and JDBI use the same arrangement through `MicronautTransactionProvider` and the JDBI equivalent ([sql › Query libraries](../micronaut-sql/components/query-libraries.md)).

## 3. @Cacheable call served by Redis

```mermaid
sequenceDiagram
    participant app as Application bean
    participant icp as CacheInterceptor (micronaut-cache)
    participant mgr as CacheManager
    participant rc as RedisCache (micronaut-redis)
    participant lt as Lettuce connection
    participant rs as Redis server
    app->>icp: call annotated method
    icp->>mgr: getCache name
    mgr-->>icp: RedisCache
    icp->>rc: get key
    rc->>lt: GET
    lt->>rs: command
    alt hit
        rs-->>icp: value
        icp-->>app: cached value
    else miss
        icp->>app: proceed with method
        icp->>rc: put key and result
    end
```

The interceptor flow is the one in [cache › Runtime flows](../micronaut-cache/flows.md). Registering `RedisCache` as a `CacheManager` provider follows from `redis-lettuce-cache` depending on `micronaut-cache-core` ([redis › Architecture](../micronaut-redis/architecture.md)); Redis activates only when the `redis` property prefix is set. Redis read and insert retries come from `micronaut-retry`. Which manager wins when several backends are on the classpath is not determined from these pages.

## 4. Oracle-backed cache

`cache-oracle` stores entries in Oracle tables `<prefix>_CACHE_ENTRY`, `_CACHE_CONFIG` and `_CACHE_STATS`, accessed through `micronaut-data-jdbc` and a datasource under `micronaut.oracle.cache` ([cache › Interfaces](../micronaut-cache/interfaces.md), [cache-oracle](../micronaut-cache/components/cache-oracle.md)). The interceptor path is the same as in flow 3, with `micronaut-data` instead of Lettuce as the transport, and the schema is bootstrapped by Flyway (optional) or manually.

## 5. Operator invalidates a cache

An operator sends `DELETE /caches/{name}`. `CachesEndpoint` calls `async().invalidateAll()` on the named cache from the `CacheManager` ([cache › Runtime flows](../micronaut-cache/flows.md)). Whether this reaches `RedisCache` instances depends on those being exposed through a `CacheManager`; this is inferred and not documented.
