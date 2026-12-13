---
title: Micronaut data access
summary: Micronaut's persistence and caching libraries - Micronaut Data repositories, SQL pools and ORMs, Redis via Lettuce, and the cache abstraction - running in-process and coupled through shared packages and SPIs.
order: 0
sources:
  - micronaut-data/index.md
  - micronaut-sql/index.md
  - micronaut-redis/index.md
  - micronaut-cache/index.md
---

# Micronaut data access

"Micronaut data access" is the set of Micronaut framework modules that let a Micronaut application store and cache data. It consists of four library repositories that all run inside the application's JVM:

- **micronaut-sql** turns configuration into JDBC pools, Hibernate, jOOQ, Jdbi, MyBatis and reactive SQL clients.
- **micronaut-data** generates repository queries at compile time and runs them on those data sources, and on R2DBC, MongoDB and Cosmos DB. It also owns transaction and connection management.
- **micronaut-cache** provides `@Cacheable` and a pluggable cache SPI with Caffeine, Ehcache, Hazelcast, Infinispan, Oracle, JCache and no-op providers.
- **micronaut-redis** connects to Redis through Lettuce and plugs Redis into that cache SPI. It also provides session storage and Pub/Sub.

None of them is deployed on its own. They connect through Maven packages, shared Java SPIs, and shared configuration such as `datasources.<name>`.

This wiki follows the C4 model. These pages cover the context and container levels. The linked knowledge base of each repository is the component level.

## System context

```mermaid
flowchart LR
    dev["Application developer"]
    ops["Operator"]
    subgraph app["Micronaut application JVM"]
        sql["micronaut-sql"]
        data["micronaut-data"]
        cache["micronaut-cache"]
        redis["micronaut-redis"]
    end
    rdbms[("Relational databases")]
    doc[("MongoDB, Cosmos DB")]
    redisSrv[("Redis")]
    dist["Hazelcast, Infinispan,<br/>Terracotta, Oracle cache"]
    dev -->|"repositories, annotations, config"| app
    ops -->|"/caches, /health"| app
    data <-->|"DataSource, SessionFactory /<br/>tx bridges"| sql
    cache -->|"cache-oracle uses"| data
    redis -->|"implements cache SPI"| cache
    sql --> rdbms
    data --> rdbms
    data --> doc
    redis --> redisSrv
    cache --> dist
```

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| micronaut-sql | Builds `DataSource` (Hikari, Tomcat, DBCP, UCP, unpooled), Hibernate `SessionFactory`, jOOQ, Jdbi, MyBatis, Vert.x and jasync beans from configuration | [micronaut-sql](../micronaut-sql/index.md) |
| micronaut-data | Compile-time repository queries. Runtime on JDBC, R2DBC, Hibernate JPA/Reactive, MongoDB and Cosmos DB. `@Transactional` and connection management | [micronaut-data](../micronaut-data/index.md) |
| micronaut-cache | Declarative caching annotations, `SyncCache`/`AsyncCache` SPI, cache providers (including Oracle via Micronaut Data JDBC), `/caches` endpoint | [micronaut-cache](../micronaut-cache/index.md) |
| micronaut-redis | Lettuce client beans. Redis cache provider for micronaut-cache, HTTP session store, Pub/Sub, health indicator | [micronaut-redis](../micronaut-redis/index.md) |

## Pages

- [System context](system-context.md): C4 level 1. Who uses the four in-process libraries, which databases, cache servers and Micronaut modules sit outside, and what crosses that boundary.
- [Containers](containers.md): C4 level 2. The four libraries, how they group into persistence and caching, and every dependency between them with confidence and evidence.
- [Integration](integration.md): Contracts between the parts (shared Maven packages, Java SPIs and beans, shared configuration and data stores) and every unmatched interface.
- [Cross-part flows](flows.md): Sequence diagrams for data source startup feeding Micronaut Data, a `@Transactional` JDBC save, Hibernate session binding, jOOQ/Jdbi joining a transaction, and `@Cacheable` on Redis and on Oracle.
- [Data ownership](data.md): Which part owns which persistent data (application schemas, Oracle cache tables `MN_CACHE_*`, Redis session and cache keys) and which part only moves data without owning it.
- [Cross-cutting concerns](cross-cutting.md): Shared conventions: artifact naming and BOMs, named `@EachProperty`/`@EachBean` fan-out, classpath activation, credentials, health, Micrometer metrics, executors, native image and testing.
