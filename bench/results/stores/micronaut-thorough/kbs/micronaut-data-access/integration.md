---
title: Integration contracts
summary: The contracts between the four parts (shared packages, the cache SPI, the caches HTTP endpoint, Redis keys and Pub/Sub channel, shared datastores) and the interfaces no source matches.
order: 30
sources:
  - micronaut-data/interfaces.md
  - micronaut-sql/interfaces.md
  - micronaut-redis/interfaces.md
  - micronaut-cache/interfaces.md
---

# Integration contracts

The parts expose no inter-service APIs. They integrate through Maven artifacts that one part consumes from another, through SPIs, and through data held in external stores. Each contract below has one provider.

## Shared libraries (inter-part)

| Contract | Provider | Consumers | Purpose | Confidence |
|---|---|---|---|---|
| `io.micronaut.sql:micronaut-jdbc` | micronaut-sql | micronaut-data (`data-jdbc`; Hibernate JPA via `micronaut-hibernate-jpa`) | `DataSource` beans per `datasources.<name>`, `BasicJdbcConfiguration` | confirmed |
| `io.micronaut.data:micronaut-data-tx` | micronaut-data | micronaut-sql (jOOQ, JDBI, Hibernate; optional, `compileOnly`) | `TransactionOperations` integration | confirmed |
| `io.micronaut.data:micronaut-data-jdbc` | micronaut-data | micronaut-cache (`cache-oracle`) | JDBC repositories for the Oracle cache tables | confirmed |
| `io.micronaut.cache:micronaut-cache-core` | micronaut-cache | micronaut-redis (`redis-lettuce-cache`) | `SyncCache`/`AsyncCache`/`CacheManager` SPI that `RedisCache` implements | confirmed |

Evidence: the `consumes` and `provides` lists in [data](../micronaut-data/interfaces.md), [sql](../micronaut-sql/interfaces.md), [cache](../micronaut-cache/interfaces.md) and [redis](../micronaut-redis/interfaces.md) Interfaces pages. The artifact ids are inferred from module names by each source, not checked against published POMs.

## The cache SPI

`cache-core` defines `CacheManager`, `SyncCache`, `AsyncCache`, `CacheKeyGenerator` and `CacheErrorHandler` ([cache › Interfaces](../micronaut-cache/interfaces.md)). `CacheInterceptor` only knows these types, so any provider that registers a `CacheManager` plugs in. Redis is one such provider, via `RedisCache` in `micronaut-redis` ([redis › redis-lettuce-cache](../micronaut-redis/components/redis-lettuce-cache.md)). Redis settings live under `redis.cache` and `redis.caches` ([redis › Interfaces](../micronaut-redis/interfaces.md)), whereas the in-tree backends use `micronaut.caches.*`, `ehcache.*`, `hazelcast.*` and `infinispan.client.hotrod`.

## HTTP endpoints

| Endpoint | Provider | Consumers | Notes |
|---|---|---|---|
| `GET /caches`, `GET /caches/{name}`, `GET /caches/{name}/{key}` | micronaut-cache (`cache-management`) | none among sources (operators) | `@Endpoint(id="caches", defaultEnabled=false)` |
| `DELETE /caches`, `DELETE /caches/{name}`, `DELETE /caches/{name}/{key}` | micronaut-cache | none among sources | invalidation |

The endpoint works on whichever `CacheManager` beans exist, so it can see a Redis cache only to the extent that `RedisCache` is registered as a `SyncCache`. That coupling is inferred from the SPI and is not documented in either source.

## Events and topics

| Name | Provider | Consumers | Notes |
|---|---|---|---|
| `micronaut:session:event:session-created` | micronaut-redis (session store; Redis Pub/Sub channel, configurable) | none among sources | session store is unrelated to the other three parts |

## Shared data stores

| Store | Owner | Others touching it | Notes |
|---|---|---|---|
| Redis keys `micronaut:session:` (`sessions:<id>`, `expiry:<id>`, `active-sessions`) | micronaut-redis | none | see [Data](data.md) |
| Oracle tables `<prefix>_CACHE_ENTRY`, `_CACHE_CONFIG`, `_CACHE_STATS` | micronaut-cache (`cache-oracle`) | micronaut-data JDBC is the access path | prefix from `micronaut.oracle.cache.prefix` |
| Application databases under `datasources.<name>` | the application | micronaut-sql builds the pools; micronaut-data executes queries on them | one `default` datasource is primary |

## Unmatched interfaces

**Consumed, no provider in this system (external):**

- micronaut-cache: Caffeine, Ehcache, Hazelcast, Infinispan (core and Hot Rod), `javax.cache:cache-api`, `micronaut-flyway`, `micronaut-micrometer-core`, `micronaut-reactor`, `micronaut-validation`, `micronaut-aop`, `micronaut-http`, `micronaut-inject`, `micronaut-management`. The datastores `MN_CACHE_ENTRY`, `MN_CACHE_CONFIG`, `MN_CACHE_STATS` are created by the same part's own migration, so they are internal rather than external.
- micronaut-data: `micronaut-r2dbc-core`, `micronaut-mongo-reactive`, `micronaut-mongo-sync`, `micronaut-azure-cosmos`, `jakarta.data-api`, `antlr4-runtime`, Spring Data (`commons`, `jpa`), `micronaut-serde-api`, `micronaut-reactor`, `micronaut-aop`, `micronaut-inject`; datastores JDBC databases, MongoDB, Azure Cosmos DB.
- micronaut-redis: `lettuce-core`, `micronaut-messaging`, `micronaut-session`, `micronaut-retry`, `micronaut-micrometer-core`, `micronaut-management`; service Redis server.
- micronaut-sql: `HikariCP`, `vertx-pg-client`, `hibernate-core`, `jdbi3-core`, `jooq`, `micronaut-validation`, `micronaut-micrometer-core`, `micronaut-aop`, `micronaut-inject`, `micronaut-management`; datastore `datasources`.

**Provided, no consumer among the sources:**

- micronaut-cache: all six `/caches` endpoints; packages `-bom`, `-ehcache`, `-hazelcast`, `-infinispan`, `-management`, `-noop`, `-oracle`.
- micronaut-data: `-azure-cosmos`, `-connection`, `-document-processor`, `-hibernate-jpa`, `-hibernate-reactive`, `-jpa`, `-model`, `-mongodb`, `-processor`, `-r2dbc`, `-spring`.
- micronaut-redis: datastore `micronaut:session:`, topic `micronaut:session:event:session-created`, packages `-bom`, `-lettuce`, `-lettuce-cache`, `-lettuce-core`, `-lettuce-pubsub`, `-lettuce-session`.
- micronaut-sql: `-hibernate-jpa`, `-hibernate-reactive`, `-jasync-sql`, `-jdbc-dbcp`, `-jdbc-hikari`, `-jdbc-sqlite`, `-jdbc-tomcat`, `-jdbc-ucp`, `-jdbc-unpooled`, `-jdbi`, `-jooq`, `-mybatis`, `-vertx-mysql-client`, `-vertx-pg-client`. These are chosen by applications, so the absence of an in-system consumer is expected. One exception is probably `micronaut-hibernate-jpa`, which [data › Interfaces](../micronaut-data/interfaces.md) mentions in prose but does not list under `consumes`.
