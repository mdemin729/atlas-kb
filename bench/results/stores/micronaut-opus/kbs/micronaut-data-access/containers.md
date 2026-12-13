---
title: Containers
summary: C4 level 2 - the four libraries (micronaut-data, micronaut-sql, micronaut-redis, micronaut-cache), how they group into persistence and caching, and every dependency between them with confidence and evidence.
order: 20
sources:
  - micronaut-data/architecture.md
  - micronaut-data/interfaces.md
  - micronaut-data/components/sql-backends.md
  - micronaut-data/components/jpa-hibernate.md
  - micronaut-data/components/transactions-and-connections.md
  - micronaut-sql/architecture.md
  - micronaut-sql/interfaces.md
  - micronaut-sql/components/hibernate.md
  - micronaut-sql/components/jdbc-core-and-pools.md
  - micronaut-sql/components/query-libraries.md
  - micronaut-redis/architecture.md
  - micronaut-redis/interfaces.md
  - micronaut-redis/components/cache.md
  - micronaut-cache/architecture.md
  - micronaut-cache/interfaces.md
  - micronaut-cache/components/oracle.md
---

# Containers

In C4 terms each source repository is a "container", but none of them is a separately running process. All four are libraries that end up in the same JVM as the application. What separates them is the published artifact set and the ownership of each concern. Deployment does not separate them.

## The parts

| Part | Group | Responsibility | Version (at KB commit) | Knowledge base |
|---|---|---|---|---|
| micronaut-sql | Persistence | Turns `datasources.*`, `jpa.*`, `vertx.*`, `jasync.*` configuration into `DataSource`, Hibernate `SessionFactory`, jOOQ `DSLContext`, `Jdbi`, MyBatis `SqlSessionFactory`, Vert.x `Pool` and jasync `Connection` beans | 7.2.1 | [micronaut-sql](../micronaut-sql/index.md) |
| micronaut-data | Persistence | Compile-time repository query generation and the runtime that runs those queries on JDBC, R2DBC, Hibernate JPA/Reactive, MongoDB and Cosmos DB. Also owns transaction (`data-tx*`) and connection (`data-connection*`) management | 5.2.5 | [micronaut-data](../micronaut-data/index.md) |
| micronaut-cache | Caching | `@Cacheable`/`@CachePut`/`@CacheInvalidate` interceptor, the `SyncCache`/`AsyncCache`/`CacheManager` SPI, and the Caffeine, Ehcache, Hazelcast, Infinispan, Oracle, JCache and no-op providers. Also the `/caches` endpoint | 6.2.0 | [micronaut-cache](../micronaut-cache/index.md) |
| micronaut-redis | Caching (and session, messaging) | Lettuce client/connection beans from `redis.*`. Implements the Redis cache provider for micronaut-cache, the HTTP session store, Pub/Sub messaging and a health indicator | 7.2.0 | [micronaut-redis](../micronaut-redis/index.md) |

The grouping into **persistence** and **caching** comes from what each library does. Neither the sources nor the user's description name a team or deployment split. micronaut-redis spans both groups only in the sense that it also stores HTTP sessions. Its link to the rest of the system is the cache SPI.

## Container diagram

```mermaid
flowchart LR
    subgraph persistence["Persistence"]
        sql["micronaut-sql<br/>DataSource, SessionFactory,<br/>jOOQ, Jdbi, MyBatis, Vert.x"]
        data["micronaut-data<br/>repositories, data-tx,<br/>data-connection, back ends"]
    end
    subgraph caching["Caching"]
        cache["micronaut-cache<br/>cache-core SPI + providers"]
        redis["micronaut-redis<br/>Lettuce, cache, session, pub/sub"]
    end
    rdbms[("Relational databases")]
    redisSrv[("Redis")]
    data -->|"micronaut-jdbc, micronaut-hibernate-jpa,<br/>micronaut-hibernate-reactive"| sql
    sql -->|"data-tx, data-tx-jdbc, data-tx-hibernate,<br/>data-connection-jdbc"| data
    sql -->|"micronaut-cache-caffeine (jdbi)"| cache
    cache -->|"micronaut-data-jdbc (cache-oracle)"| data
    cache -->|"micronaut-jdbc-hikari (cache-oracle)"| sql
    redis -->|"implements SyncCache from<br/>micronaut-cache-core"| cache
    sql -->|"JDBC, wire protocol"| rdbms
    data -->|"JDBC, R2DBC via drivers"| rdbms
    redis -->|"Lettuce"| redisSrv
```

The dependency graph between micronaut-data and micronaut-sql runs **both ways**. micronaut-data builds on micronaut-sql's `DataSource` and `SessionFactory` beans. micronaut-sql in turn has optional (`compileOnly`) bridges into Micronaut Data's transaction managers. micronaut-data owns transactions on purpose: [sql › JDBC core and pools](../micronaut-sql/components/jdbc-core-and-pools.md) states that "transaction management for plain JDBC comes from `micronaut-data-tx-jdbc`, not from this repository". The link works without a build cycle because every edge from sql to data is `compileOnly` or confined to a single leaf module. The only exception is `jdbc-sqlite`, which uses an SPI.

## Relationships

| # | Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|---|
| 1 | JDBC back end gets `DataSource` beans and `datasources.*` pool configuration | micronaut-data (`data-jdbc`, `data-connection-jdbc`) | micronaut-sql (`micronaut-jdbc` + a pool module) | Maven package `io.micronaut.sql:micronaut-jdbc`. `DefaultJdbcRepositoryOperations` is `@EachBean(DataSource.class)` | confirmed | [data › Interfaces](../micronaut-data/interfaces.md#libraries-runtime--api-dependencies), [data › SQL back ends](../micronaut-data/components/sql-backends.md), [sql › Interfaces](../micronaut-sql/interfaces.md) |
| 2 | Hibernate back end gets `SessionFactory` / `JpaConfiguration` beans built from `jpa.<name>.*` | micronaut-data (`data-hibernate-jpa`) | micronaut-sql (`hibernate-jpa`) | Package `io.micronaut.sql:micronaut-hibernate-jpa` (implementation, excluding `io.micronaut.data`) | confirmed | [data › JPA and Hibernate](../micronaut-data/components/jpa-hibernate.md#modules), [sql › Hibernate](../micronaut-sql/components/hibernate.md) |
| 3 | Hibernate Reactive back end gets the reactive `SessionFactory` | micronaut-data (`data-hibernate-reactive`) | micronaut-sql (`hibernate-reactive`) | Package `io.micronaut.sql:micronaut-hibernate-reactive` (`api`) | confirmed | [data › JPA and Hibernate](../micronaut-data/components/jpa-hibernate.md#modules), [sql › Hibernate](../micronaut-sql/components/hibernate.md#hibernate-reactive) |
| 4 | Hibernate's current session and transactions come from Micronaut Data | micronaut-sql (`hibernate-jpa`) | micronaut-data (`data-tx-hibernate`) | `compileOnly` package `micronaut-data-tx-hibernate`. `CurrentSessionContextClassSettingSupplier` sets `io.micronaut.transaction.hibernate.MicronautSessionContext`, which `data-tx-hibernate` defines | confirmed | [sql › Hibernate](../micronaut-sql/components/hibernate.md#responsibility), [data › JPA and Hibernate](../micronaut-data/components/jpa-hibernate.md#transactions-and-connections) |
| 5 | jOOQ and Jdbi join Micronaut transactions | micronaut-sql (`jooq`, `jdbi`) | micronaut-data (`data-tx`, `data-tx-jdbc`) | `MicronautTransactionProvider` and `MicronautDataTransactionHandler` are `@EachBean(DataSourceTransactionManager.class)` | confirmed | [sql › Query libraries](../micronaut-sql/components/query-libraries.md), [data › Transactions and connections](../micronaut-data/components/transactions-and-connections.md) |
| 6 | SQLite tells Micronaut Data that connections cannot be set read-only | micronaut-sql (`jdbc-sqlite`) | micronaut-data (`data-connection-jdbc`) | ServiceLoader SPI `io.micronaut.data.connection.ConnectionCapabilities`, implemented by `SqliteConnectionCapabilities` | confirmed (package match, documented on the sql side only) | [sql › JDBC core and pools](../micronaut-sql/components/jdbc-core-and-pools.md#sqlite-jdbc-sqlite) |
| 7 | micronaut-sql unwraps Micronaut Data's proxied `DataSource` before type checks | micronaut-sql (`DataSourceResolver`) | micronaut-data (`DelegatingDataSource`, `ContextualAwareDataSource` in `data-connection-jdbc`) | Bean SPI `io.micronaut.jdbc.DataSourceResolver`. sql names "Micronaut Data's transaction-aware proxies" in general terms. Which resolver implementation unwraps them is not determined from the sources | inferred | [sql › Architecture](../micronaut-sql/architecture.md#unwrapping-proxied-data-sources), [data › Transactions and connections](../micronaut-data/components/transactions-and-connections.md) |
| 8 | Jdbi's internal cache uses Micronaut's Caffeine | micronaut-sql (`jdbi`) | micronaut-cache (`cache-caffeine`) | Runtime package `io.micronaut.cache:micronaut-cache-caffeine`. `jdbi3-core` is consumed with Caffeine excluded | confirmed | [sql › Query libraries](../micronaut-sql/components/query-libraries.md#jdbi) |
| 9 | Oracle cache provider stores entries through Micronaut Data JDBC repositories | micronaut-cache (`cache-oracle`) | micronaut-data (`data-jdbc`, `data-processor`) | `OracleCacheEntryRepository` and `OracleCacheStatsRepository` are `@JdbcRepository(dialect = ORACLE, dataSource = "${micronaut.oracle.cache.datasource}")` | confirmed | [cache › Oracle provider](../micronaut-cache/components/oracle.md#beans) |
| 10 | Oracle cache provider uses a Hikari connection pool | micronaut-cache (`cache-oracle`) | micronaut-sql (`jdbc-hikari`) | Package `io.micronaut.sql:micronaut-jdbc-hikari` (implementation) | confirmed | [cache › Oracle provider](../micronaut-cache/components/oracle.md#dependencies) |
| 11 | Redis is a micronaut-cache provider | micronaut-redis (`redis-lettuce-cache`) | micronaut-cache (`cache-core`) | Package `io.micronaut.cache:micronaut-cache-core` (`api`). `RedisCache` / `RedisConnectionPoolCache` are `SyncCache` beans per `redis.caches.<name>`. Default key serializer `DefaultStringKeySerializer` comes from cache-core | confirmed (cache side says Redis caching is "implemented in other Micronaut repositories") | [redis › Cache](../micronaut-redis/components/cache.md), [cache › Index](../micronaut-cache/index.md) |
| 12 | Shared `datasources.<name>` configuration block | micronaut-sql, micronaut-data, micronaut-cache | same application configuration | Pool modules, `DataJdbcConfiguration` and `OracleCacheSchemaExecutor` each bind or read keys under `datasources.<name>` | confirmed | [sql › Architecture](../micronaut-sql/architecture.md#configuration-driven-each-bean-fan-out), [data › SQL back ends](../micronaut-data/components/sql-backends.md#configuration), [cache › Oracle provider](../micronaut-cache/components/oracle.md#schema-initialization-at-startup) |

Summary: **11 confirmed**, **1 inferred** (#7). Contracts and unmatched interfaces are listed in [Integration](integration.md). The scenarios that use these edges are in [Flows](flows.md).

### Build-catalog evidence

The build files also show the coupling. micronaut-data resolves `hibernate-core` and `micronaut-jdbc` through the `mnSql` version-catalog alias (`mnSql.hibernate.core`, `mnSql.micronaut.jdbc`). micronaut-cache resolves `ojdbc11` through `mnSql.ojdbc11` ([data › Interfaces](../micronaut-data/interfaces.md), [data › SQL back ends](../micronaut-data/components/sql-backends.md), [cache › Interfaces](../micronaut-cache/interfaces.md#libraries)). The KBs do not show which micronaut-sql version each build pins.

## Not related

- micronaut-redis has no documented dependency on micronaut-data or micronaut-sql, and they have none on it.
- micronaut-data does not depend on micronaut-cache. The `cache` hits in its KB concern internal caches such as `DataInterceptorResolver`.
- micronaut-sql's `hibernate-jpa` has a `JCacheManagerSettingSupplier` and an optional `hibernate-jcache` dependency. micronaut-cache-core has a `JCacheManager` that activates when a `javax.cache.CacheManager` bean exists. Both talk to JSR-107, but neither KB says that one feeds the other. No relationship is claimed ([sql › Hibernate](../micronaut-sql/components/hibernate.md#extension-points-beans), [cache › Architecture](../micronaut-cache/architecture.md#caches-are-beans-resolved-by-name)).
