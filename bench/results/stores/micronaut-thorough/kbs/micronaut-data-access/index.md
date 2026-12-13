---
title: Micronaut data access
summary: Four Micronaut library sets (Micronaut Data, SQL, Cache and Redis) that give an application repositories, JDBC and ORM access, declarative caching and Redis integration.
order: 0
sources:
  - micronaut-data/index.md
  - micronaut-sql/index.md
  - micronaut-redis/index.md
  - micronaut-cache/index.md
---

# Micronaut data access

This system is the set of Micronaut modules for persistence and caching. A Micronaut application adds them as dependencies and they run inside its process. Micronaut Data compiles repository interfaces into queries. Micronaut SQL builds the JDBC pools and ORM and query-library beans. Micronaut Cache provides `@Cacheable` caching over pluggable backends. Micronaut Redis provides Lettuce clients, a Redis cache, sessions and Pub/Sub. The wiki follows the C4 model: context and container pages here, with component detail in the source knowledge bases.

```mermaid
flowchart LR
    app["Micronaut application"]
    data["micronaut-data"]
    sql["micronaut-sql"]
    cache["micronaut-cache"]
    redis["micronaut-redis"]
    dbs[("Databases: JDBC, MongoDB, Cosmos DB")]
    rs[("Redis")]
    app --> data
    app --> sql
    app --> cache
    app --> redis
    data --> sql
    sql -.-> data
    cache --> data
    redis --> cache
    data --> dbs
    sql --> dbs
    redis --> rs
```

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| micronaut-data | Compile-time repository queries, runtime execution on JDBC, R2DBC, Hibernate, MongoDB, Cosmos DB; transaction layer | [micronaut-data](../micronaut-data/index.md) |
| micronaut-sql | `datasources.*` to JDBC pools, Hibernate, jOOQ, JDBI, MyBatis, Vert.x and jasync clients | [micronaut-sql](../micronaut-sql/index.md) |
| micronaut-cache | Cache annotations, interceptor, Caffeine/Ehcache/Hazelcast/Infinispan/Oracle/NoOp backends, `/caches` endpoint | [micronaut-cache](../micronaut-cache/index.md) |
| micronaut-redis | Lettuce integration, Redis cache, session store, health, Pub/Sub | [micronaut-redis](../micronaut-redis/index.md) |

## Pages

- [System context](system-context.md): the system boundary, actors, external stores and what crosses it.
- [Containers](containers.md): the four parts, their relationships with confidence ratings.
- [Integration contracts](integration.md): shared packages, the cache SPI, `/caches` endpoints, Redis keys and channel, and unmatched interfaces.
- [Cross-part flows](flows.md): repository call over a pooled DataSource, Hibernate with Data transactions, Redis and Oracle cache calls.
- [Data ownership](data.md): which part owns which stored data and how it moves.
