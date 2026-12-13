---
title: Data model (Oracle cache schema)
summary: Tables, indexes, PL/SQL procedures and scheduler jobs created by the cache-oracle Flyway migration, their Java entity mappings, and the eviction algorithm of the cleanup procedure.
order: 70
sources:
  - cache-oracle/src/main/resources/db/migration/oracle-cache/V1__oracle_cache_schema.sql
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/persistence/CacheEntryEntity.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/persistence/CacheEntryId.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/persistence/CacheConfigEntity.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/persistence/CacheStatsEntity.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/persistence/OracleCacheEntryRepository.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/schema/OracleCacheSchemaExecutor.java
---

# Data model (Oracle cache schema)

Only the [Oracle provider](components/oracle.md) persists data. The other providers keep data in memory or in the external product (Hazelcast `IMap`, Infinispan `RemoteCache`, Ehcache tiers) and define no schema in this repository.

The schema is a single Flyway migration, `cache-oracle/src/main/resources/db/migration/oracle-cache/V1__oracle_cache_schema.sql`. Every object name starts with the `${cachePrefix}` placeholder, filled from `micronaut.oracle.cache.prefix` (default `MN`, upper-cased by `OracleCacheSchemaExecutor`). Below `MN` is used for readability. Flyway history is kept in `FLYWAY_SCHEMA_HISTORY_MN`, so several prefixes can coexist in one database schema.

## Tables

```mermaid
erDiagram
    MN_CACHE_CONFIG ||--o{ MN_CACHE_ENTRY : "CACHE_NAME (logical)"
    MN_CACHE_CONFIG ||--o| MN_CACHE_STATS : "CACHE_NAME (logical)"
    MN_CACHE_ENTRY {
        VARCHAR2 CACHE_NAME PK
        RAW KEY_HASH PK
        BLOB KEY_PAYLOAD
        BLOB VALUE_PAYLOAD
        NUMBER VALUE_WEIGHT
        TIMESTAMP CREATED_AT
        TIMESTAMP LAST_ACCESS_AT
        TIMESTAMP EXPIRES_AT
    }
    MN_CACHE_CONFIG {
        VARCHAR2 CACHE_NAME PK
        NUMBER BLOCKING
        NUMBER LOCK_WAIT_TIMEOUT_MS
        NUMBER CLEANUP_INTERVAL_SECONDS
        NUMBER CLEANUP_BATCH_SIZE
        NUMBER MAXIMUM_SIZE
        NUMBER MAXIMUM_WEIGHT
        TIMESTAMP CREATED_AT
        TIMESTAMP UPDATED_AT
    }
    MN_CACHE_STATS {
        VARCHAR2 CACHE_NAME PK
        NUMBER HIT_COUNT
        NUMBER MISS_COUNT
        NUMBER PUT_COUNT
        NUMBER INVALIDATE_COUNT
        TIMESTAMP UPDATED_AT
    }
```

There are no foreign keys; the tables are related only by `CACHE_NAME`.

| Table | Java entity | Written by | Notes |
|---|---|---|---|
| `MN_CACHE_ENTRY` | `CacheEntryEntity` with embedded `CacheEntryId(cacheName, keyHash)` | `OracleSyncCache` via `OracleCacheEntryRepository`, `MN_CACHE_PUT_BLOCKING`, cleanup | `KEY_HASH` is SHA-256 (`RAW(32)`) of the OSON key payload; `VALUE_PAYLOAD` is OSON; `VALUE_PAYLOAD` is null only transiently inside the blocking procedure; `VALUE_WEIGHT` is the payload byte length |
| `MN_CACHE_CONFIG` | `CacheConfigEntity` (mapped but no repository) | `MN_CACHE_UPSERT_CONFIG` at startup | Mirror of `micronaut.caches.<name>` Oracle settings; read by the cleanup procedure for size/weight limits |
| `MN_CACHE_STATS` | `CacheStatsEntity` via `OracleCacheStatsRepository` | `MN_CACHE_UPDATE_STATS` | Cumulative counters; only maintained when `record-stats=true` |

All timestamps are `TIMESTAMP(6) WITH TIME ZONE`.

### Indexes

| Index | Columns | Serves |
|---|---|---|
| `MN_CACHE_ENTRY_PK` | `CACHE_NAME, KEY_HASH` | Point lookups |
| `MN_CACHE_ENTRY_EXPIRES_IDX` | `CACHE_NAME, EXPIRES_AT` | Expired-row cleanup |
| `MN_CACHE_ENTRY_ACCESS_IDX` | `CACHE_NAME, LAST_ACCESS_AT, CREATED_AT` | LRU ordering for size/weight eviction |

## Stored procedures

| Procedure | Called from | What it does |
|---|---|---|
| `MN_CACHE_UPSERT_CONFIG(name, blocking, lockWaitMs, cleanupIntervalSec, batchSize, maxSize, maxWeight, now)` | `OracleCacheSchemaExecutor` (JDBC `CallableStatement`) | `MERGE` into `MN_CACHE_CONFIG` |
| `MN_CACHE_REGISTER_CLEANUP_JOB(name, intervalSec)` | `OracleCacheSchemaExecutor` | Creates or updates a `DBMS_SCHEDULER` job named `MN_CACHE_CLEANUP_<NORMALIZED_NAME>` (upper-cased, non `[A-Z0-9_]` replaced by `_`, truncated to 111 chars) running `MN_CACHE_CLEANUP_CACHE(name, NULL)` every `intervalSec` seconds; tolerates concurrent creation (ORA-27477) |
| `MN_CACHE_CLEANUP_CACHE(name, batchSize)` | Scheduler job; `OracleCacheEntryRepository.runCleanupProcedure` | Evicts expired rows, then enforces `MAXIMUM_SIZE`, then `MAXIMUM_WEIGHT` |
| `MN_CACHE_PUT_BLOCKING(name, keyHash, keyPayload, valuePayload, expiresAt, weight, insertOnly, OUT status)` | `OracleCacheEntryRepository.blockingPut` | Insert-first write; returns `INSERTED`, `UPDATED_PAYLOAD` or `UPDATED_TIMESTAMP` |
| `MN_CACHE_UPDATE_STATS(name, hit, miss, put, invalidate, updatedAt)` | `OracleCacheStatsRepository.updateStats` | `MERGE` that increments counters, creating the row if missing |

### Cleanup algorithm

`MN_CACHE_CLEANUP_CACHE` uses an effective batch size of `LEAST(5000, GREATEST(1, NVL(p_batch, NVL(config_batch, 100))))` and loops in batches until nothing is deleted:

1. **Expiry** - delete rows whose `EXPIRES_AT` is before `SYSTIMESTAMP`, compared in UTC via `SYS_EXTRACT_UTC` so session time zones do not matter.
2. **Size** - while row count exceeds `MAXIMUM_SIZE`, delete the least-recently-used rows (`ORDER BY NVL(LAST_ACCESS_AT, CREATED_AT), CREATED_AT, KEY_HASH`).
3. **Weight** - while `SUM(NVL(VALUE_WEIGHT,1))` exceeds `MAXIMUM_WEIGHT`, delete LRU rows whose running weight covers the overage.

Limits therefore are approximate and enforced only every `cleanup-interval`; between runs a cache can exceed them.

### Blocking put

`MN_CACHE_PUT_BLOCKING` sets a savepoint and inserts a placeholder row (null payload) so concurrent blocking writers serialize on the primary key, then updates the payload. On `DUP_VAL_ON_INDEX` it either refreshes only timestamps (`insertOnly=1`, status `UPDATED_TIMESTAMP`) or overwrites the payload (`UPDATED_PAYLOAD`). Other errors roll back to the savepoint and re-raise. `LOCK_WAIT_TIMEOUT_MS` is stored in config but not referenced by this procedure.

## Migrations

There is one version (`V1`). `OracleCacheFlywaySchemaMigrator` also scans `classpath:db/test-migration/oracle-cache`, which is a test-only location (not present under `src/main`). When a schema already contains objects but no `FLYWAY_SCHEMA_HISTORY_<PREFIX>` table, Flyway baselines at version `0` and still applies `V1`.
