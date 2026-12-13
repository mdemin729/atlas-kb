---
title: Containers
summary: C4 level 2 view of the four parts (micronaut-data, micronaut-sql, micronaut-cache, micronaut-redis), their responsibilities and a table of the relationships between them with confidence.
order: 20
sources:
  - micronaut-data/architecture.md
  - micronaut-data/interfaces.md
  - micronaut-sql/architecture.md
  - micronaut-sql/interfaces.md
  - micronaut-redis/architecture.md
  - micronaut-redis/interfaces.md
  - micronaut-cache/architecture.md
  - micronaut-cache/interfaces.md
---

# Containers

Every part is a multi-module Gradle library set with its own version and Maven group. None is a service. The parts fall into two domains: **persistence** (`micronaut-data`, `micronaut-sql`) and **caching** (`micronaut-cache`, `micronaut-redis`).

## Parts

| Part | Group / version | Responsibility | Knowledge base |
|---|---|---|---|
| micronaut-data | `io.micronaut.data` 5.2.5 | Compile-time repository processing into precomputed queries, a thin runtime, and JDBC, R2DBC, Hibernate, MongoDB and Cosmos DB backends; the shared transaction/connection layer (`data-tx`, `data-connection`) | [micronaut-data](../micronaut-data/index.md) |
| micronaut-sql | `io.micronaut.sql` 7.2.1 | Turns `datasources.*`, `jpa.*` and similar properties into JDBC pools, Hibernate, jOOQ, JDBI, MyBatis and Vert.x/jasync client beans | [micronaut-sql](../micronaut-sql/index.md) |
| micronaut-cache | `io.micronaut.cache` 6.2.0 | `@Cacheable`/`@CachePut`/`@CacheInvalidate`, the `CacheManager`/`SyncCache`/`AsyncCache` SPI, Caffeine, Ehcache, Hazelcast, Infinispan, Oracle and NoOp backends, the `caches` endpoint | [micronaut-cache](../micronaut-cache/index.md) |
| micronaut-redis | `io.micronaut.redis` 7.2.0 | Lettuce clients, a Redis-backed cache, HTTP session store, health indicator and annotation-driven Pub/Sub | [micronaut-redis](../micronaut-redis/index.md) |

## Relationship diagram

```mermaid
flowchart TD
    subgraph persistence["Persistence"]
        data["micronaut-data<br/>(data-jdbc, data-tx, ...)"]
        sql["micronaut-sql<br/>(jdbc, hibernate-jpa, jooq, ...)"]
    end
    subgraph caching["Caching"]
        cache["micronaut-cache<br/>(cache-core, cache-oracle, ...)"]
        redis["micronaut-redis<br/>(redis-lettuce-cache, ...)"]
    end
    data -->|"micronaut-jdbc: DataSource beans"| sql
    sql -.->|"optional micronaut-data-tx"| data
    cache -->|"cache-oracle uses micronaut-data-jdbc"| data
    redis -->|"micronaut-cache-core SPI"| cache
```

The persistence pair is mutually dependent at the artifact level. `micronaut-data` needs `micronaut-jdbc` for `DataSource` management, and `micronaut-sql` modules (jOOQ, JDBI, Hibernate) use `micronaut-data-tx` only as an optional `compileOnly` dependency. Data depends on sql in the required direction. Sql depends on data only optionally.

## Relationships

| Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|
| Data uses SQL's DataSource management | micronaut-data | micronaut-sql | package `io.micronaut.sql:micronaut-jdbc` (`data-jdbc`; also `micronaut-hibernate-jpa` for `data-hibernate-jpa`) | confirmed | [data › Interfaces](../micronaut-data/interfaces.md), [sql › Interfaces](../micronaut-sql/interfaces.md) |
| SQL integrates Data transactions | micronaut-sql | micronaut-data | optional `compileOnly` package `io.micronaut.data:micronaut-data-tx` (+ `-hibernate`, `-jdbc`) for jOOQ, JDBI and Hibernate sessions | confirmed | [sql › Interfaces](../micronaut-sql/interfaces.md), [sql › Hibernate](../micronaut-sql/components/hibernate.md), [sql › Query libraries](../micronaut-sql/components/query-libraries.md), [data › Transactions and connections](../micronaut-data/components/transactions-and-connections.md) |
| Oracle cache runs on Data JDBC | micronaut-cache | micronaut-data | package `io.micronaut.data:micronaut-data-jdbc` in `cache-oracle` | confirmed | [cache › Interfaces](../micronaut-cache/interfaces.md) |
| Redis cache implements the cache SPI | micronaut-redis | micronaut-cache | package `io.micronaut.cache:micronaut-cache-core` in `redis-lettuce-cache` | confirmed | [redis › Interfaces](../micronaut-redis/interfaces.md), [cache › Interfaces](../micronaut-cache/interfaces.md) |
| Oracle cache reaches DataSource via SQL pool | micronaut-cache | micronaut-sql | `cache-oracle` consumes `micronaut-jdbc-hikari`, listed on the cache side only | inferred | [cache › Interfaces](../micronaut-cache/interfaces.md) |
| Data Hibernate backend uses SQL's JPA configuration | micronaut-data | micronaut-sql | `data-hibernate-jpa` uses Hibernate/JPA config from `micronaut-sql` | confirmed | [data › Backends](../micronaut-data/components/backends.md), [data › Interfaces](../micronaut-data/interfaces.md) |

There is no direct dependency between `micronaut-redis` and `micronaut-data` or `micronaut-sql`, nor between `micronaut-sql` and either cache part.

## Shared conventions

All four use compile-time DI and AOP, `@Requires`-gated optional integrations declared `compileOnly`, a BOM per part, and a per-instance bean model keyed by configuration name (`datasources.<name>`, `redis.servers.<name>`, `micronaut.caches.<name>`). See [Integration](integration.md) for the contracts.
