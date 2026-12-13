---
title: Containers
summary: C4 level 2 view of the four parts (micronaut-data, micronaut-sql, micronaut-cache, micronaut-redis), what each owns, and a table of every relationship between them with confidence and evidence.
order: 20
sources:
  - micronaut-data/architecture.md
  - micronaut-data/interfaces.md
  - micronaut-sql/architecture.md
  - micronaut-sql/interfaces.md
  - micronaut-cache/architecture.md
  - micronaut-cache/interfaces.md
  - micronaut-redis/architecture.md
  - micronaut-redis/interfaces.md
---

# Containers

All four parts are multi-module Gradle libraries; none runs on its own. They are grouped by domain: **persistence** (`micronaut-data`, `micronaut-sql`) and **caching** (`micronaut-cache`, `micronaut-redis`).

```mermaid
flowchart TD
    subgraph persistence["Persistence"]
        data["micronaut-data<br/>repositories, queries, tx"]
        sql["micronaut-sql<br/>DataSource pools, Hibernate, jOOQ, JDBI"]
    end
    subgraph caching["Caching"]
        cache["micronaut-cache<br/>cache-core + backends"]
        redis["micronaut-redis<br/>Lettuce, cache, session, pubsub"]
    end
    data -->|"micronaut-jdbc"| sql
    sql -.->|"optional micronaut-data-tx"| data
    cache -->|"cache-oracle: micronaut-data-jdbc"| data
    redis -->|"micronaut-cache-core"| cache
```

## Parts

| Part | Responsibility | Owns | Knowledge base |
|---|---|---|---|
| `micronaut-data` (v5.2.5, `io.micronaut.data`) | Compile-time repository queries executed via JDBC, R2DBC, Hibernate, MongoDB, Cosmos DB; own connection/transaction layer | `data-*` artifacts, `micronaut.data.*` config | [micronaut-data](../micronaut-data/index.md) |
| `micronaut-sql` (v7.2.1, `io.micronaut.sql`) | Turns `datasources.*`, `jpa.*`, `jooq.*` etc. into pools, `SessionFactory`, `DSLContext`, `Jdbi`, Vert.x clients | `micronaut-jdbc*`, `micronaut-hibernate-*`, `micronaut-jooq`, ... | [micronaut-sql](../micronaut-sql/index.md) |
| `micronaut-cache` (v6.2.0, `io.micronaut.cache`) | `@Cacheable`/`@CachePut`/`@CacheInvalidate` interceptor, `CacheManager` SPI, Caffeine/Ehcache/Hazelcast/Infinispan/Oracle/NoOp backends, `/caches` endpoint | `micronaut-cache-*`, `micronaut.caches.*` | [micronaut-cache](../micronaut-cache/index.md) |
| `micronaut-redis` (v7.2.0, `io.micronaut.redis`) | Lettuce client beans, Redis `SyncCache`/`AsyncCache`, HTTP session store, annotation-driven Pub/Sub, health | `micronaut-redis-*`, `redis.*` config | [micronaut-redis](../micronaut-redis/index.md) |

## Relationships

```mermaid
flowchart LR
    subgraph data_p["micronaut-data"]
        dj["data-jdbc"]
        dh["data-hibernate-jpa"]
        dtx["data-tx"]
    end
    subgraph sql_p["micronaut-sql"]
        jdbc["jdbc"]
        hjpa["hibernate-jpa"]
        jooq["jooq / jdbi"]
    end
    subgraph cache_p["micronaut-cache"]
        core["cache-core"]
        oracle["cache-oracle"]
    end
    subgraph redis_p["micronaut-redis"]
        rcache["redis-lettuce-cache"]
    end
    dj -->|"uses DataSource"| jdbc
    dh -->|"uses micronaut-hibernate-jpa"| hjpa
    jooq -.->|"optional tx adapter"| dtx
    oracle -->|"micronaut-data-jdbc"| dj
    rcache -->|"implements SyncCache"| core
```

| Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|
| JDBC DataSource management | `micronaut-data` | `micronaut-sql` | Gradle dependency `io.micronaut.sql:micronaut-jdbc` (also `micronaut-hibernate-jpa` for Hibernate) | confirmed | [data › Interfaces](../micronaut-data/interfaces.md), provided in [sql › Interfaces](../micronaut-sql/interfaces.md) |
| Optional transaction integration | `micronaut-sql` | `micronaut-data` | `compileOnly` `io.micronaut.data:micronaut-data-tx` (+ `-hibernate`, `-jdbc`) in jOOQ and JDBI modules | confirmed | [sql › Interfaces](../micronaut-sql/interfaces.md), provided in [data › Interfaces](../micronaut-data/interfaces.md) |
| Oracle cache storage | `micronaut-cache` (`cache-oracle`) | `micronaut-data` | Gradle dependency `io.micronaut.data:micronaut-data-jdbc`; JDBC entities and repositories | confirmed | [cache › Interfaces](../micronaut-cache/interfaces.md), [cache › cache-oracle](../micronaut-cache/components/cache-oracle.md) |
| Redis cache SPI | `micronaut-redis` (`redis-lettuce-cache`) | `micronaut-cache` | `api` dependency on `micronaut-cache-core`; `RedisCache` implements `SyncCache`/`AsyncCache` | confirmed | [redis › Interfaces](../micronaut-redis/interfaces.md), [redis › redis-lettuce-cache](../micronaut-redis/components/redis-lettuce-cache.md) |
| Oracle cache uses a pool | `micronaut-cache` | `micronaut-sql` | `cache-oracle` also depends on `micronaut-jdbc-hikari` | inferred (artifact named in cache's consumption notes; the coordinates `io.micronaut.sql:micronaut-jdbc-hikari` match sql's provided list but are not listed as a structured `consumes`) | [cache › Interfaces](../micronaut-cache/interfaces.md), [sql › Interfaces](../micronaut-sql/interfaces.md) |
| Dependency cycle at module level | `micronaut-data` <-> `micronaut-sql` | | Each side's dependency on the other is a different artifact (`micronaut-jdbc` vs `micronaut-data-tx`) and the sql side is optional/`compileOnly` | confirmed | see rows above |

The data-to-sql and sql-to-data links are two distinct artifact dependencies; the sources do not say how the build resolves the version coupling between the repositories.

Next: [Integration](integration.md) for the contracts, [Flows](flows.md) for scenarios.
