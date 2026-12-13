---
title: System context
summary: C4 level 1 for Micronaut data access - who uses the four in-process libraries, which databases, cache servers and Micronaut modules sit outside, and what crosses that boundary.
order: 10
sources:
  - micronaut-data/index.md
  - micronaut-data/architecture.md
  - micronaut-data/interfaces.md
  - micronaut-sql/index.md
  - micronaut-sql/architecture.md
  - micronaut-sql/interfaces.md
  - micronaut-redis/index.md
  - micronaut-redis/architecture.md
  - micronaut-redis/interfaces.md
  - micronaut-cache/index.md
  - micronaut-cache/architecture.md
  - micronaut-cache/interfaces.md
---

# System context

## What the system is

"Micronaut data access" is the group of Micronaut framework modules that handle persistence and caching for a Micronaut application. It is made of four library repositories: [micronaut-data](../micronaut-data/index.md), [micronaut-sql](../micronaut-sql/index.md), [micronaut-redis](../micronaut-redis/index.md) and [micronaut-cache](../micronaut-cache/index.md).

None of the four is a deployable service. Each publishes Maven artifacts (`io.micronaut.data`, `io.micronaut.sql`, `io.micronaut.redis`, `io.micronaut.cache`). The artifacts run inside the host application's Micronaut `ApplicationContext`. All four knowledge bases say this explicitly ([data › Architecture](../micronaut-data/architecture.md), [sql › Architecture](../micronaut-sql/architecture.md), [redis › Architecture](../micronaut-redis/architecture.md), [cache › Architecture](../micronaut-cache/architecture.md)). So the "system boundary" here is a set of JARs on the application classpath. It is not a network perimeter. Everything crosses it either:

- **inward**, as configuration (`datasources.*`, `jpa.*`, `redis.*`, `micronaut.caches.*`, ...), annotations and injected beans, or
- **outward**, as driver traffic to databases and cache servers. That traffic is made from inside the application process.

## Context diagram

```mermaid
flowchart LR
    dev["Application developer<br/>writes repositories, entities,<br/>cache annotations, config"]
    ops["Operator / monitoring tool"]
    subgraph app["Micronaut application process"]
        sys["Micronaut data access<br/>micronaut-data, micronaut-sql,<br/>micronaut-redis, micronaut-cache"]
        mn["Other Micronaut modules<br/>core, management, micrometer,<br/>r2dbc, mongo, azure, serde, session"]
    end
    rdbms[("Relational databases<br/>Postgres, MySQL, MariaDB, Oracle,<br/>SQL Server, H2, SQLite")]
    doc[("MongoDB / Azure Cosmos DB")]
    redis[("Redis server or cluster")]
    dist["Hazelcast cluster, Infinispan<br/>Hot Rod server, Terracotta server"]
    dev -->|"compile-time processing, configuration"| sys
    ops -->|"HTTP /caches, /health"| mn
    sys -->|"SPIs, beans, health indicators, metrics"| mn
    sys -->|"JDBC, R2DBC, Vert.x / jasync wire protocol"| rdbms
    sys -->|"Mongo driver, Cosmos SDK"| doc
    sys -->|"Lettuce, RESP over TCP/TLS"| redis
    sys -->|"IMap, RemoteCache, cluster URI"| dist
```

## People

| Actor | Interaction | Evidence |
|---|---|---|
| Application developer | Declares `@Repository` interfaces and entities. Micronaut Data's annotation processor turns them into queries at compile time. The developer also writes the configuration that micronaut-sql and micronaut-redis turn into beans, and annotates methods with `@Cacheable` / `@CachePut` / `@CacheInvalidate` | [data › Index](../micronaut-data/index.md), [sql › Architecture](../micronaut-sql/architecture.md), [cache › Index](../micronaut-cache/index.md) |
| Operator / monitoring tool | Reads and invalidates caches through the `caches` management endpoint (`GET`/`DELETE /caches...`, disabled by default). Reads health contributions (`redis`, `vertx-pg-client`, `vertx-mysql-client`, `postgres-reactive`) on the application's `/health` endpoint, which Micronaut management owns | [cache › Interfaces](../micronaut-cache/interfaces.md), [redis › Interfaces](../micronaut-redis/interfaces.md), [sql › Interfaces](../micronaut-sql/interfaces.md) |

## External systems

| External system | Reached by | How | Evidence |
|---|---|---|---|
| Relational databases (PostgreSQL, MySQL, MariaDB, Oracle Database, SQL Server, H2, SQLite, plus other JDBC drivers known to `JdbcDatabaseManager`) | micronaut-sql (pools, Hibernate, jOOQ, Jdbi, MyBatis, Vert.x, jasync), micronaut-data (JDBC, R2DBC, Hibernate back ends) | JDBC through a `DataSource`, R2DBC `ConnectionFactory`, or native wire protocol (Vert.x, jasync) | [sql › Interfaces](../micronaut-sql/interfaces.md#databases-and-external-systems), [data › Interfaces](../micronaut-data/interfaces.md#databases) |
| Oracle Database (as cache store) | micronaut-cache (`cache-oracle`) | `@JdbcRepository` repositories plus PL/SQL procedures on a named datasource | [cache › Oracle provider](../micronaut-cache/components/oracle.md) |
| MongoDB, Azure Cosmos DB | micronaut-data (`data-mongodb`, `data-azure-cosmos`) | `MongoClient` from micronaut-mongo, Cosmos clients from micronaut-azure | [data › Document back ends](../micronaut-data/components/document-backends.md) |
| Redis (standalone, master/replica or cluster) | micronaut-redis | Lettuce. The session store also subscribes to the keyspace notifications `__keyevent@*:expired` / `__keyevent@*:del` | [redis › Interfaces](../micronaut-redis/interfaces.md) |
| Hazelcast cluster, Infinispan Hot Rod server, Terracotta server | micronaut-cache (`cache-hazelcast`, `cache-infinispan`, `cache-ehcache`) | Native clients, only when the corresponding provider module is on the classpath | [cache › Interfaces](../micronaut-cache/interfaces.md#external-systems) |
| Micronaut framework modules outside this system (core, management, micrometer, r2dbc, mongo, azure, serde, session, messaging, retry, flyway, spring) | all four | Library dependencies. Many are `compileOnly` and activate only when the application brings them | each source's `interfaces.md` |

The micronaut-cache user guide also describes MicroStream caching, which another repository implements. That repository is not part of this system ([cache › Index](../micronaut-cache/index.md)).

## What flows across the boundary

| Direction | What | Example |
|---|---|---|
| In | Source code processed at compile time | `@JdbcRepository` interfaces turned into `@Query`/`@DataMethod` metadata ([data › Flows](../micronaut-data/flows.md)) |
| In | Configuration | `datasources.<name>.*`, `jpa.<name>.*`, `r2dbc.datasources.*`, `redis.*`, `redis.caches.*`, `micronaut.caches.*`, `micronaut.oracle.cache.*`. See [Cross-cutting concerns](cross-cutting.md) |
| In | Application method calls | Repository calls, `@Transactional` services, `@Cacheable` methods |
| Out | Queries and commands | SQL, JPA-QL, Mongo JSON, Cosmos SQL, Redis commands (`GET`, `PSETEX`, `SCAN`...) |
| Out | Health and metrics | Health indicators and Micrometer binders (Hikari, Hibernate, Caffeine, JCache, Lettuce latency) |
| Out | Observable state | Redis session keys under `micronaut:session:` and the `micronaut:session:event:session-created` channel. Oracle cache tables `MN_CACHE_*`. See [Data ownership](data.md) |

For the parts inside the boundary, see [Containers](containers.md).
