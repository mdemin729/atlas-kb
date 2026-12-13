---
title: Integration
summary: Contracts between the four parts - shared Maven packages, the /caches HTTP endpoint, the Redis session topic and key namespace, the Oracle cache tables - with providers, consumers and unmatched interfaces.
order: 30
sources:
  - micronaut-data/interfaces.md
  - micronaut-sql/interfaces.md
  - micronaut-cache/interfaces.md
  - micronaut-redis/interfaces.md
  - micronaut-cache/components/cache-oracle.md
  - micronaut-redis/components/redis-lettuce-cache.md
---

# Integration

The parts are libraries, so almost every contract is a Maven package consumed at build time. The only network-facing contracts are the `/caches` endpoint and Redis keys/channels. Overview of the parts: [Containers](containers.md).

## Shared libraries (package contracts between parts)

| Package | Provider | Consumer | Purpose | Confidence | Sources |
|---|---|---|---|---|---|
| `io.micronaut.sql:micronaut-jdbc` | `micronaut-sql` | `micronaut-data` (`data-jdbc`, `data-tx-jdbc`) | DataSource management for JDBC repositories | confirmed | [data](../micronaut-data/interfaces.md), [sql](../micronaut-sql/interfaces.md) |
| `io.micronaut.sql:micronaut-hibernate-jpa` | `micronaut-sql` | `micronaut-data` (`data-hibernate-jpa`) | Hibernate integration; named in data's consumption notes, not as a structured `consumes` entry | inferred | [data › Interfaces](../micronaut-data/interfaces.md) |
| `io.micronaut.data:micronaut-data-tx` | `micronaut-data` | `micronaut-sql` (`jooq`, `jdbi`; `-hibernate`, `-jdbc` variants) | Optional (`compileOnly`) transaction adapters | confirmed | [sql](../micronaut-sql/interfaces.md), [data](../micronaut-data/interfaces.md) |
| `io.micronaut.data:micronaut-data-jdbc` | `micronaut-data` | `micronaut-cache` (`cache-oracle`) | Repositories over the Oracle cache tables | confirmed | [cache](../micronaut-cache/interfaces.md), [cache-oracle](../micronaut-cache/components/cache-oracle.md) |
| `io.micronaut.cache:micronaut-cache-core` | `micronaut-cache` | `micronaut-redis` (`redis-lettuce-cache`) | Cache SPI (`SyncCache`, `AsyncCache`) implemented by `RedisCache` | confirmed | [redis](../micronaut-redis/interfaces.md), [redis-lettuce-cache](../micronaut-redis/components/redis-lettuce-cache.md) |
| `io.micronaut.sql:micronaut-jdbc-hikari` | `micronaut-sql` | `micronaut-cache` (`cache-oracle`) | Connection pool for the Oracle cache | inferred | [cache › Interfaces](../micronaut-cache/interfaces.md) |

Each part also publishes a BOM (`micronaut-data-bom`, `micronaut-sql-bom`, `micronaut-cache-bom`, `micronaut-redis-bom`) that no other part consumes.

## HTTP API

| Endpoint | Provider | Notes |
|---|---|---|
| `GET /caches`, `GET /caches/{name}`, `GET /caches/{name}/{key}` | `micronaut-cache` (`cache-management`) | `@Endpoint(id="caches", defaultEnabled=false)`; reads cache info |
| `DELETE /caches`, `DELETE /caches/{name}`, `DELETE /caches/{name}/{key}` | `micronaut-cache` | Invalidates all, one cache, or one key |

No consumer inside the system. It works over whichever `CacheManager` is active, so it also covers `RedisCache` when `micronaut-redis` is used (inferred from the shared SPI; not stated by either source). Details: [cache › Flows](../micronaut-cache/flows.md).

## Events and topics

| Name | Provider | Consumer | Notes |
|---|---|---|---|
| `micronaut:session:event:session-created` | `micronaut-redis` (`redis-lettuce-session`) | none known | Redis Pub/Sub channel, configurable; see [redis › Interfaces](../micronaut-redis/interfaces.md) |

## Shared data stores

| Store | Owner | Users | Notes |
|---|---|---|---|
| `datasources.<name>` relational databases | user databases, configured via `micronaut-sql` | `micronaut-data` JDBC/Hibernate, jOOQ, JDBI, MyBatis | see [Data](data.md) |
| `<prefix>_CACHE_ENTRY`, `_CACHE_CONFIG`, `_CACHE_STATS` (default prefix `MN`) | `micronaut-cache` (`cache-oracle`) | only `cache-oracle` | Oracle tables with PL/SQL and `DBMS_SCHEDULER` jobs |
| `micronaut:session:` Redis keys (`sessions:<id>`, `expiry:<id>`, `active-sessions`) | `micronaut-redis` | session store | |
| Redis keys of `redis.caches.*` | `micronaut-redis` | `RedisCache` | namespace configurable |

## Unmatched interfaces

Consumed but provided by no part of this system (external):

- `micronaut-data`: MongoDB, Azure Cosmos DB, JDBC databases (datastores); `micronaut-r2dbc-core`, `micronaut-mongo-reactive`, `micronaut-mongo-sync`, `micronaut-azure-cosmos`, `micronaut-serde-api`, `micronaut-reactor`, `jakarta.data-api`, `spring-data-commons`, `spring-data-jpa`, `antlr4-runtime`, `micronaut-inject`, `micronaut-aop`.
- `micronaut-sql`: HikariCP, `hibernate-core`, `jooq`, `jdbi3-core`, `vertx-pg-client`, `micronaut-validation`, `micronaut-micrometer-core`, `micronaut-management`, `micronaut-inject`, `micronaut-aop`; datastore `datasources`.
- `micronaut-cache`: Caffeine, Ehcache, Hazelcast, Infinispan (core and Hot Rod), `javax.cache:cache-api`, `micronaut-flyway`, `micronaut-micrometer-core`, `micronaut-reactor`, `micronaut-validation`, `micronaut-aop`, `micronaut-http`, `micronaut-inject`, `micronaut-management`; datastores `MN_CACHE_ENTRY`, `MN_CACHE_CONFIG`, `MN_CACHE_STATS` are consumed by `cache-oracle` but owned by that same part (they are created by its own migration).
- `micronaut-redis`: `lettuce-core`, `micronaut-messaging`, `micronaut-session`, `micronaut-retry`, `micronaut-micrometer-core`, `micronaut-management`; service "Redis server".

Provided but with no consumer in this system (consumers are applications): all `micronaut-data-*` artifacts other than `-tx`, `-jdbc`; `micronaut-sql` artifacts other than `micronaut-jdbc`, `-hibernate-jpa` (inferred), `-jdbc-hikari` (inferred); `micronaut-cache` backends (`-caffeine`, `-ehcache`, `-hazelcast`, `-infinispan`, `-oracle`, `-noop`, `-management`); `micronaut-redis` artifacts (`-lettuce`, `-core`, `-session`, `-pubsub`); the `/caches` endpoints; the session topic and key namespace.

Not found in the sources: any contract where `micronaut-redis` talks to `micronaut-data` or `micronaut-sql`, or `micronaut-sql` to either cache part.
