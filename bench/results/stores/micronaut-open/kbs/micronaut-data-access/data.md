---
title: Data ownership
summary: Which part owns which data store - user databases behind datasources, Oracle cache tables, Redis cache entries, session keys and Pub/Sub channel - and how data moves between parts.
order: 50
sources:
  - micronaut-sql/interfaces.md
  - micronaut-data/interfaces.md
  - micronaut-cache/components/cache-oracle.md
  - micronaut-redis/interfaces.md
  - micronaut-redis/components/redis-lettuce-cache.md
---

# Data ownership

None of the four libraries owns business data. Application databases belong to the application; the libraries only connect to them, and own a few technical stores.

| Data | Owner | Accessed by | How |
|---|---|---|---|
| Application relational data (`datasources.<name>`) | the application | `micronaut-sql` opens pools; `micronaut-data` (JDBC, Hibernate), jOOQ, JDBI, MyBatis query | Connection config lives in `micronaut-sql` (`BasicJdbcConfiguration`, prefix `datasources`); queries come from `micronaut-data` |
| R2DBC, MongoDB, Azure Cosmos DB data | the application | `micronaut-data` only | Clients come from modules outside this system ([data › Interfaces](../micronaut-data/interfaces.md)) |
| Oracle cache tables `<prefix>_CACHE_ENTRY/_CONFIG/_STATS` | `micronaut-cache` (`cache-oracle`) | `cache-oracle` via Micronaut Data JDBC repositories | Schema from `V1__oracle_cache_schema.sql`; no FK between tables; cleanup by `DBMS_SCHEDULER` ([cache-oracle](../micronaut-cache/components/cache-oracle.md)) |
| In-memory and cluster cache entries (Caffeine, Ehcache, Hazelcast, Infinispan) | `micronaut-cache` backends | `CacheInterceptor` | per-backend config prefixes ([cache › Interfaces](../micronaut-cache/interfaces.md)) |
| Redis cache entries | `micronaut-redis` (`redis-lettuce-cache`) | `RedisCache` | `redis.caches.<name>` with `namespace`, serializers and TTL policy |
| Redis session keys `micronaut:session:` (`sessions:<id>`, `expiry:<id>`, `active-sessions`) | `micronaut-redis` (`redis-lettuce-session`) | `RedisSessionStore` | Keyspace notifications `Egx` are enabled with `CONFIG SET` if possible |
| Channel `micronaut:session:event:session-created` | `micronaut-redis` | no known subscriber in this system | Pub/Sub |

## Propagation

- Cached values are copies of application data computed by annotated methods. Invalidation is by `@CacheInvalidate`, TTLs, or the `/caches` endpoint; the sources describe no propagation from a database write to a cache (for example no Micronaut Data repository calling the cache). Not determined from the sources.
- Credential changes to `datasources.NAME.username/password` are propagated to live pools by a `RefreshEvent` handler in `micronaut-sql` ([sql › Flows](../micronaut-sql/flows.md)).
- Schema generation for application entities is outside this system's sources, apart from Hibernate `create-drop` ordering at shutdown.
