---
title: System context
summary: C4 level 1 view of Micronaut data access, covering who uses the four persistence and caching libraries, which external systems they reach and what crosses the boundary.
order: 10
sources:
  - micronaut-data/index.md
  - micronaut-data/architecture.md
  - micronaut-sql/index.md
  - micronaut-sql/architecture.md
  - micronaut-redis/index.md
  - micronaut-cache/index.md
  - micronaut-cache/architecture.md
---

# System context

"Micronaut data access" is not a deployable system. It is four Gradle library sets that a Micronaut application adds to its classpath. All of the code runs inside the user's application process. Nothing here is a server, apart from the optional `/caches` management endpoint that is served by the host application.

## Actors and external systems

| Actor / system | Role relative to the system | Source |
|---|---|---|
| Application developer | Writes `@Repository` interfaces, `@Cacheable` methods and `datasources.*` / `redis.*` configuration | [micronaut-data › Architecture](../micronaut-data/architecture.md) |
| Operator | Calls the `caches` management endpoint to inspect or invalidate caches | [micronaut-cache › Runtime flows](../micronaut-cache/flows.md) |
| Relational databases | Reached over JDBC (H2, MySQL, MariaDB, PostgreSQL, SQL Server, Oracle) or R2DBC | [micronaut-data › Interfaces](../micronaut-data/interfaces.md), [micronaut-sql › Interfaces](../micronaut-sql/interfaces.md) |
| MongoDB, Azure Cosmos DB | Document stores reached by Micronaut Data | [micronaut-data › Interfaces](../micronaut-data/interfaces.md) |
| Redis server or cluster | Cache, session and Pub/Sub store, reached through Lettuce | [micronaut-redis › Interfaces](../micronaut-redis/interfaces.md) |
| Hazelcast, Infinispan, Ehcache Terracotta | Remote cache backends | [micronaut-cache › Interfaces](../micronaut-cache/interfaces.md) |
| Rest of the Micronaut platform | Core DI/AOP, Reactor, Serde, Validation, Micrometer, Management, Session, Retry, Messaging, Flyway | each source's Interfaces page |

```mermaid
flowchart LR
    dev["Application developer"]
    op["Operator"]
    subgraph sys["Micronaut data access (libraries inside the application)"]
        data["micronaut-data"]
        sql["micronaut-sql"]
        cache["micronaut-cache"]
        redis["micronaut-redis"]
    end
    mn["Micronaut platform<br/>core, aop, reactor, serde, validation,<br/>management, micrometer, session"]
    rdb[("Relational databases")]
    doc[("MongoDB / Azure Cosmos DB")]
    rs[("Redis server / cluster")]
    remote[("Hazelcast / Infinispan / Ehcache cluster")]
    dev -->|"repositories, annotations, config"| sys
    op -->|"HTTP /caches"| cache
    sys --> mn
    data -->|"JDBC / R2DBC"| rdb
    sql -->|"JDBC / Vert.x / jasync"| rdb
    data --> doc
    redis -->|"Lettuce"| rs
    cache --> remote
```

## What crosses the boundary

- **Inbound (developer-facing):** Maven artifacts (`io.micronaut.data:*`, `io.micronaut.sql:*`, `io.micronaut.cache:*`, `io.micronaut.redis:*`), annotations (`@Repository`, `@JdbcRepository`, `@Cacheable`, `@RedisListener` and others) and configuration prefixes (`datasources.*`, `jpa.*`, `micronaut.data.*`, `micronaut.caches.*`, `redis.*`).
- **Outbound:** database wire protocols, the Redis protocol, and the native protocols of cache clusters.
- **Management:** `GET`/`DELETE` on `/caches` (disabled by default) and health indicators for Redis and the reactive SQL clients.

See [Containers](containers.md) for the parts, [Integration](integration.md) for the contracts, and [Flows](flows.md) for end-to-end scenarios.
