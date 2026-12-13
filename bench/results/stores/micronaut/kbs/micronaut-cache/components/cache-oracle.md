---
title: cache-oracle
summary: Oracle database-backed cache module - tables, PL/SQL procedures, schema bootstrap via Flyway or manual executor, cleanup jobs; requires an Oracle datasource.
order: 40
sources:
  - cache-oracle/build.gradle
  - cache-oracle/src/main/resources/db/migration/oracle-cache/V1__oracle_cache_schema.sql
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/schema/OracleCacheSchemaInitializer.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/persistence/OracleCacheEntryRepository.java
---

# cache-oracle

Stores cache entries in an Oracle database (new in 6.2.0 per `@since` tags). Package `io.micronaut.cache.oracle`.

## Structure

| Area | Classes |
|---|---|
| Cache | `OracleCacheFactory`, `OracleSyncCache` |
| Config | `OracleCacheConfiguration` (`@EachProperty` under `micronaut.caches`), `OracleCacheDataSourceConfiguration` (`micronaut.oracle.cache`) |
| Persistence | Micronaut Data JDBC entities `CacheEntryEntity`, `CacheEntryId`, `CacheConfigEntity`, `CacheStatsEntity`; repositories `OracleCacheEntryRepository`, `OracleCacheStatsRepository` |
| Serialization | `OracleCacheKey`, `OracleKeySerializer` (keys are stored as hash plus payload) |
| Schema | `OracleCacheSchemaMigrator`, `OracleCacheFlywaySchemaMigrator` (needs Flyway on classpath), `OracleCacheSchemaExecutor`, `OracleCacheSchemaInitializer` (runs on `ApplicationStartupEvent`) |

The module is gated by `cache.enabled` not false (`package-info.java`). The table prefix is `${micronaut.oracle.cache.prefix:`MN`}` (default `MN`), so tables are `MN_CACHE_ENTRY`, `MN_CACHE_CONFIG`, `MN_CACHE_STATS`.

## Schema (`V1__oracle_cache_schema.sql`)

```mermaid
erDiagram
    CACHE_CONFIG {
        varchar2 CACHE_NAME PK
        number BLOCKING
        number LOCK_WAIT_TIMEOUT_MS
        number CLEANUP_INTERVAL_SECONDS
        number CLEANUP_BATCH_SIZE
        number MAXIMUM_SIZE
        number MAXIMUM_WEIGHT
    }
    CACHE_ENTRY {
        varchar2 CACHE_NAME PK
        raw KEY_HASH PK
        blob KEY_PAYLOAD
        blob VALUE_PAYLOAD
        number VALUE_WEIGHT
        timestamp EXPIRES_AT
        timestamp LAST_ACCESS_AT
    }
    CACHE_STATS {
        varchar2 CACHE_NAME PK
        number HIT_COUNT
        number MISS_COUNT
        number PUT_COUNT
        number INVALIDATE_COUNT
    }
    CACHE_CONFIG ||--o{ CACHE_ENTRY : "by CACHE_NAME (no FK declared)"
    CACHE_CONFIG ||--o| CACHE_STATS : "by CACHE_NAME (no FK declared)"
```

Table names are prefixed (`<prefix>_CACHE_ENTRY`, etc.). The migration also defines PL/SQL procedures: `_CACHE_UPSERT_CONFIG`, `_CACHE_UPDATE_STATS`, `_CACHE_CLEANUP_CACHE` (deletes expired rows, then evicts LRU by max size and by max weight in bounded batches of up to 5000), `_CACHE_REGISTER_CLEANUP_JOB` (creates or updates a `DBMS_SCHEDULER` job named `<prefix>_CACHE_CLEANUP_<NAME>` every N seconds), and `_CACHE_PUT_BLOCKING` (placeholder insert to serialize writers; returns `INSERTED`, `UPDATED_PAYLOAD` or `UPDATED_TIMESTAMP`).

## Behaviour worth knowing

- Eviction and expiry are done inside the database by scheduler jobs, not by the JVM.
- Expiry comparisons use UTC so results do not depend on session time zone.
- Dependencies: `micronaut-data-jdbc`, `ojdbc11`, Hikari, Serde Jackson and Oracle JDBC JSON serde; Flyway (`flyway-oracle`, `micronaut-flyway`) is `compileOnly`.
- The schema-creation flow when Flyway is absent is handled by `OracleCacheSchemaExecutor`; its details were not read in depth.
