---
title: Data ownership
summary: Which of the four parts owns which stored data (application databases, Oracle cache tables, Redis cache and session keys, in-memory caches) and how that data moves between parts.
order: 50
sources:
  - micronaut-data/interfaces.md
  - micronaut-sql/interfaces.md
  - micronaut-redis/interfaces.md
  - micronaut-cache/interfaces.md
  - micronaut-cache/architecture.md
---

# Data ownership

The system owns no business data. Application tables, collections and containers belong to the application. The parts own technical data only.

| Data | Owner | Written by | Read by | Source |
|---|---|---|---|---|
| Application relational tables | application | micronaut-data repositories, or code using micronaut-sql jOOQ / JDBI / MyBatis / Hibernate beans | same | [data › Interfaces](../micronaut-data/interfaces.md), [sql › Interfaces](../micronaut-sql/interfaces.md) |
| Documents in MongoDB / Cosmos DB | application | micronaut-data (`data-mongodb`, `data-azure-cosmos`) | micronaut-data | [data › Interfaces](../micronaut-data/interfaces.md) |
| Connection pools and `DataSource` beans | micronaut-sql | built from `datasources.<name>` | micronaut-data JDBC, application | [sql › Architecture](../micronaut-sql/architecture.md) |
| Oracle `<prefix>_CACHE_ENTRY`, `_CACHE_CONFIG`, `_CACHE_STATS` | micronaut-cache (`cache-oracle`) | PL/SQL procedures and scheduler jobs | `cache-oracle` | [cache › Interfaces](../micronaut-cache/interfaces.md) |
| In-memory caches (Caffeine, Ehcache, Hazelcast, Infinispan) | micronaut-cache | `CacheInterceptor` | same | [cache › Architecture](../micronaut-cache/architecture.md) |
| Redis cache entries | micronaut-redis (`RedisCache`) | `CacheInterceptor` through the cache SPI | same | [redis › Interfaces](../micronaut-redis/interfaces.md) |
| Redis keys `sessions:<id>`, `expiry:<id>`, `active-sessions` under `micronaut:session:` | micronaut-redis (`RedisSessionStore`) | the session store | the session store; keyspace events need `notify-keyspace-events Egx` | [redis › Interfaces](../micronaut-redis/interfaces.md) |

## Propagation

- Data does not flow between parts by replication. Parts hand each other **beans and connections**: a pool built by micronaut-sql is used by micronaut-data, and by the Oracle cache through micronaut-data.
- Cached values are copies of whatever the annotated application method returned; invalidation is the application's job via `@CacheInvalidate`, `@CachePut` or the `/caches` endpoint ([cache › Runtime flows](../micronaut-cache/flows.md)).
- There is no documented mechanism that invalidates a cache when a micronaut-data repository writes. Not determined from the sources.
