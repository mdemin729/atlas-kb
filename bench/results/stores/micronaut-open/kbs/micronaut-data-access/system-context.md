---
title: System context
summary: C4 level 1 view of Micronaut data access - the four libraries as one system, the developers and operators around it, and the databases, Redis and third-party libraries it touches.
order: 10
sources:
  - micronaut-data/index.md
  - micronaut-data/architecture.md
  - micronaut-sql/architecture.md
  - micronaut-redis/architecture.md
  - micronaut-cache/architecture.md
---

# System context

"Micronaut data access" is not a deployable service. It is a set of four library repositories that a Micronaut application adds to its classpath: [micronaut-data](../micronaut-data/index.md), [micronaut-sql](../micronaut-sql/index.md), [micronaut-cache](../micronaut-cache/index.md) and [micronaut-redis](../micronaut-redis/index.md). Together they cover persistence (repositories, SQL pools, ORMs) and caching (annotation-driven cache abstraction, in-memory and distributed backends, Redis). The "system boundary" is therefore the application's classpath and configuration, not a network port, apart from one optional HTTP endpoint (`/caches`).

## Context diagram

```mermaid
flowchart LR
    dev["Application developer<br/>writes @Repository, @Cacheable"]
    ops["Operator<br/>/caches endpoint, health"]
    subgraph sys["Micronaut data access"]
        data["micronaut-data"]
        sql["micronaut-sql"]
        cache["micronaut-cache"]
        redis["micronaut-redis"]
    end
    app["Micronaut application<br/>(host process)"]
    mncore["Micronaut core modules<br/>inject, aop, http, management, reactor, validation"]
    obs["Micrometer"]
    rdb[("Relational databases<br/>JDBC / R2DBC")]
    docdb[("MongoDB, Azure Cosmos DB")]
    redisrv[("Redis server / cluster")]
    clusters[("Hazelcast, Infinispan, Terracotta")]
    dev --> app
    ops --> app
    app --> sys
    sys --> mncore
    sys -.->|"optional metrics"| obs
    sql --> rdb
    data --> rdb
    data --> docdb
    redis --> redisrv
    cache --> clusters
    cache -->|"Oracle backend"| rdb
```

## Actors

| Actor | Interaction | Evidence |
|---|---|---|
| Application developer | Declares `@Repository` interfaces (processed at compile time), sets `datasources.*`, `jpa.*`, `redis.*`, `micronaut.caches.*` properties, annotates beans with `@Cacheable` | [micronaut-data › Architecture](../micronaut-data/architecture.md), [micronaut-sql › Interfaces](../micronaut-sql/interfaces.md), [micronaut-cache › Interfaces](../micronaut-cache/interfaces.md) |
| Operator | Calls the `caches` management endpoint (disabled by default) and reads the `redis` health indicator and Vert.x/jasync health indicators | [micronaut-cache › Interfaces](../micronaut-cache/interfaces.md), [micronaut-redis › Interfaces](../micronaut-redis/interfaces.md), [micronaut-sql › Interfaces](../micronaut-sql/interfaces.md) |

## External systems

| External system | Reached by | Source |
|---|---|---|
| JDBC databases (H2, MySQL, MariaDB, PostgreSQL, SQL Server, Oracle) | `micronaut-sql` pools (`datasources.<name>`), used by `micronaut-data` JDBC/Hibernate and the Oracle cache | [micronaut-data › Interfaces](../micronaut-data/interfaces.md), [micronaut-sql › Interfaces](../micronaut-sql/interfaces.md) |
| R2DBC databases, MongoDB, Azure Cosmos DB | `micronaut-data` backends, through `micronaut-r2dbc-core`, `micronaut-mongo-*`, `micronaut-azure-cosmos` (modules from outside this system) | [micronaut-data › Interfaces](../micronaut-data/interfaces.md) |
| Redis server or cluster | `micronaut-redis` via Lettuce (`redis.uri`, `redis.uris`, `redis.servers.*`) | [micronaut-redis › Interfaces](../micronaut-redis/interfaces.md) |
| Hazelcast cluster, Infinispan server (Hot Rod), Ehcache Terracotta | Remote cache backends of `micronaut-cache` | [micronaut-cache › Interfaces](../micronaut-cache/interfaces.md) |
| Micronaut core and sibling modules (`micronaut-inject`, `-aop`, `-http`, `-management`, `-reactor`, `-validation`, `-micrometer-core`, `-session`, `-retry`, `-messaging`, `-serde-api`) | Compile and runtime dependencies | each source's `interfaces.md` |
| Third-party libraries (HikariCP, Hibernate, jOOQ, JDBI, Lettuce, Caffeine, Ehcache, ...) | Wrapped by the modules | each source's `interfaces.md` |

## What crosses the boundary

- **Inbound:** Maven artifacts, source annotations, configuration properties; HTTP `GET`/`DELETE` on `/caches` (see [Integration](integration.md)).
- **Outbound:** SQL and document queries to databases, Redis commands (including Pub/Sub on `micronaut:session:event:session-created`), cache cluster protocols.

Internal structure: [Containers](containers.md). Scenarios: [Flows](flows.md).
