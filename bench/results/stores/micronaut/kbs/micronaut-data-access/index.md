---
title: Micronaut data access
summary: Four Micronaut libraries for persistence and caching - Micronaut Data repositories, SQL pools and ORMs, the cache abstraction with pluggable backends, and Redis via Lettuce - and how they fit together.
order: 0
sources:
  - micronaut-data/index.md
  - micronaut-sql/index.md
  - micronaut-cache/index.md
  - micronaut-redis/index.md
---

# Micronaut data access

This system is the set of Micronaut libraries that give an application persistence and caching. `micronaut-sql` turns `datasources.*` properties into pools and ORM beans, `micronaut-data` compiles repository interfaces into precomputed queries run over JDBC, R2DBC, Hibernate, MongoDB or Cosmos DB, `micronaut-cache` provides `@Cacheable` with swappable backends, and `micronaut-redis` supplies Lettuce clients plus a Redis cache, session store and Pub/Sub. The wiki follows the C4 model: context and containers here, components in the source knowledge bases.

```mermaid
flowchart LR
    app["Micronaut application"]
    subgraph sys["Micronaut data access"]
        data["micronaut-data"]
        sql["micronaut-sql"]
        cache["micronaut-cache"]
        redis["micronaut-redis"]
    end
    db[("Relational and document databases")]
    rs[("Redis")]
    app --> sys
    data -->|"micronaut-jdbc"| sql
    sql -.->|"data-tx (optional)"| data
    cache -->|"cache-oracle"| data
    redis -->|"cache-core SPI"| cache
    sql --> db
    data --> db
    redis --> rs
```

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| `micronaut-data` | Compile-time repository queries, connection/transaction layer, multiple backends | [micronaut-data](../micronaut-data/index.md) |
| `micronaut-sql` | JDBC pools, Hibernate, jOOQ, JDBI, MyBatis, Vert.x/jasync clients from configuration | [micronaut-sql](../micronaut-sql/index.md) |
| `micronaut-cache` | Cache annotations, `CacheManager` SPI, Caffeine/Ehcache/Hazelcast/Infinispan/Oracle/NoOp, `/caches` endpoint | [micronaut-cache](../micronaut-cache/index.md) |
| `micronaut-redis` | Lettuce integration, Redis cache, HTTP session store, Pub/Sub, health | [micronaut-redis](../micronaut-redis/index.md) |

## Pages

- [System context](system-context.md) - the system as one box, its actors and external systems.
- [Containers](containers.md) - the four parts, grouping and a relationship table with confidence.
- [Integration](integration.md) - package, HTTP, topic and datastore contracts, plus unmatched interfaces.
- [Flows](flows.md) - repository call to pooled DataSource, Redis-backed @Cacheable, Oracle cache, cache endpoint.
- [Data ownership](data.md) - which part owns which store and how data propagates.
- [Cross-cutting conventions](cross-cutting.md) - configuration prefixes, optional integrations, observability, build.
