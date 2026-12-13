---
title: Data ownership
summary: Which part owns which persistent data - application schemas, Oracle cache tables MN_CACHE_*, Redis session and cache keys - and which part only moves data without owning it.
order: 50
sources:
  - micronaut-data/interfaces.md
  - micronaut-sql/interfaces.md
  - micronaut-redis/interfaces.md
  - micronaut-redis/components/cache.md
  - micronaut-cache/interfaces.md
  - micronaut-cache/data-model.md
  - micronaut-cache/components/oracle.md
---

# Data ownership

The four parts are libraries, so most of the data they touch belongs to the **application**. Only two parts define storage layouts of their own: micronaut-cache (`cache-oracle`) and micronaut-redis (session store and cache keys).

## Ownership table

| Data | Owner | Stored in | Written / read by | Evidence |
|---|---|---|---|---|
| Application tables and collections (entities) | The application | Any configured relational database, MongoDB, Cosmos DB | micronaut-data repositories, or micronaut-sql's Hibernate / jOOQ / Jdbi / MyBatis / Vert.x / jasync clients | "Micronaut Data owns no schema of its own" ([data › Interfaces](../micronaut-data/interfaces.md#databases)). micronaut-sql hard-codes no database names ([sql › Interfaces](../micronaut-sql/interfaces.md#databases-and-external-systems)) |
| `MN_CACHE_ENTRY`, `MN_CACHE_CONFIG`, `MN_CACHE_STATS` tables. PL/SQL procedures `MN_CACHE_*`. `DBMS_SCHEDULER` jobs `MN_CACHE_CLEANUP_<CACHE_NAME>`. `FLYWAY_SCHEMA_HISTORY_MN` | micronaut-cache (`cache-oracle`). `MN` is the default of `micronaut.oracle.cache.prefix` | The Oracle database behind `micronaut.oracle.cache.datasource` | micronaut-data `@JdbcRepository` repositories over a micronaut-sql Hikari pool. Flyway at startup | [cache › Data model](../micronaut-cache/data-model.md), [cache › Interfaces](../micronaut-cache/interfaces.md) |
| Session hashes, expiry keys and active-sessions sorted set under `micronaut:session:` | micronaut-redis (`redis-lettuce-session`) | Redis | `RedisSessionStore` | [redis › Interfaces](../micronaut-redis/interfaces.md) |
| Cache entries `<namespace>:<cache>:...` or `<cache>:...` | micronaut-redis (`redis-lettuce-cache`). Cache semantics come from micronaut-cache | Redis | `RedisCache`, `RedisConnectionPoolCache` | [redis › Cache](../micronaut-redis/components/cache.md#resolution-rules-in-abstractrediscache) |
| In-memory and distributed cache entries | micronaut-cache providers (Caffeine, Ehcache, Hazelcast, Infinispan) | Heap, off-heap or disk, Terracotta, Hazelcast cluster, Infinispan server | Provider `SyncCache` implementations | [cache › Architecture](../micronaut-cache/architecture.md) |

## How data moves between parts

```mermaid
flowchart LR
    app["Application entities"]
    data["micronaut-data<br/>repositories"]
    sql["micronaut-sql<br/>DataSource pools"]
    cacheCore["micronaut-cache<br/>CacheInterceptor"]
    oracleProv["cache-oracle"]
    redisCache["micronaut-redis<br/>RedisCache"]
    rdb[("Application database")]
    ora[("Oracle: MN_CACHE_*")]
    redis[("Redis")]
    app --> data
    data --> sql
    sql --> rdb
    cacheCore --> oracleProv
    cacheCore --> redisCache
    oracleProv -->|"JdbcRepository"| data
    data -.->|"cache datasource"| sql
    sql -.-> ora
    redisCache --> redis
```

- **Method results → cache store.** `CacheInterceptor` writes method return values into the configured provider. For Oracle, keys and values are encoded as OSON with Micronaut Serde, and keys are hashed with SHA-256. For Redis, keys go through `DefaultStringKeySerializer` and values through `JdkSerializer` unless configured otherwise ([cache › Oracle provider](../micronaut-cache/components/oracle.md#keys-and-values), [redis › Cache](../micronaut-redis/components/cache.md)).
- **Cache store ↔ application database.** Not connected. No part writes through to, or reads from, the application's own tables on behalf of the cache. Whether the Oracle cache datasource and an application datasource may point at the same database is up to configuration. The sources do not discuss it.
- **Expiry.** Oracle cache entries expire lazily on read and through the database cleanup job, which runs independently of the application. Redis entries expire through Redis TTLs (`PSETEX`, `PEXPIRE`).

## Schema management

| Store | Who creates the schema |
|---|---|
| Application tables | The application. micronaut-data's optional `schema-generate` (`CREATE`, `CREATE_DROP`, ...) and Hibernate's settings under `jpa.<name>.properties` can create them on request |
| Oracle cache tables | `cache-oracle` through Flyway at `ApplicationStartupEvent`, only when Flyway is on the classpath. Otherwise the schema is applied externally from `V1__oracle_cache_schema.sql` ([cache › Oracle provider](../micronaut-cache/components/oracle.md#schema-initialization-at-startup)) |
| Redis keys | Created on write. The session store issues `CONFIG SET notify-keyspace-events Egx` at startup unless that is disabled ([redis › Interfaces](../micronaut-redis/interfaces.md#consumes)) |
