---
title: Oracle provider
summary: The cache-oracle module (new in 6.2.0) - persistent cache on Oracle Database via Micronaut Data JDBC; datasource selection, key hashing, fail-open circuit, blocking writes, expiry, stats and startup schema migration.
order: 60
sources:
  - cache-oracle/build.gradle
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/OracleCacheFactory.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/OracleSyncCache.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/configuration/OracleCacheConfiguration.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/configuration/OracleCacheDataSourceConfiguration.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/persistence/OracleCacheEntryRepository.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/persistence/OracleCacheStatsRepository.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/serialization/OracleKeySerializer.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/schema/OracleCacheSchemaInitializer.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/schema/OracleCacheSchemaExecutor.java
  - cache-oracle/src/main/java/io/micronaut/cache/oracle/schema/OracleCacheFlywaySchemaMigrator.java
  - src/main/docs/guide/oracle.adoc
---

# Oracle provider

`cache-oracle` (artifact `io.micronaut.cache:micronaut-cache-oracle`, `@since 6.2.0`) stores cache entries in Oracle Database tables. It is the only provider whose storage schema is owned by this repository; the tables and PL/SQL procedures are described in [Data model](../data-model.md). Because it is the first release, binary-compatibility checks (`findBaseline`, `japicmp`) are disabled in `cache-oracle/build.gradle`.

## Dependencies

| Scope | Dependency | Used for |
|---|---|---|
| implementation | `io.micronaut.data:micronaut-data-jdbc` (+ `micronaut-data-processor`) | `@JdbcRepository` repositories |
| implementation | `io.micronaut.sql:micronaut-jdbc-hikari`, `com.oracle.database.jdbc:ojdbc11` | Connection pool and driver |
| implementation | `io.micronaut.serde:micronaut-serde-oracle-jdbc-json`, `micronaut-serde-jackson` | Binary OSON encoding of keys and values |
| compileOnly | `io.micronaut.flyway:micronaut-flyway`, `org.flywaydb:flyway-database-oracle` | Optional schema migration at startup |

## Configuration

Global settings (`OracleCacheDataSourceConfiguration`, prefix `micronaut.oracle.cache`):

| Key | Default | Meaning |
|---|---|---|
| `micronaut.oracle.cache.datasource` | none - **required** | Name of the Micronaut datasource (`datasources.<name>`) used by repositories and schema init |
| `micronaut.oracle.cache.prefix` | `MN` | Prefix of every SQL object (`MN_CACHE_ENTRY`, `MN_CACHE_PUT_BLOCKING`, ...). Blank falls back to `MN` with a warning |

Per-cache settings (`OracleCacheConfiguration`, `@EachProperty("micronaut.caches")`) add to the base `CacheConfiguration` keys (`expire-after-write`, `expire-after-access`, `maximum-size`, `maximum-weight`, `record-stats`):

| Key | Default | Meaning |
|---|---|---|
| `blocking` | `false` | Write through the `<prefix>_CACHE_PUT_BLOCKING` procedure instead of plain insert/replace |
| `lock-wait-timeout` | `5s` | Stored in `<prefix>_CACHE_CONFIG.LOCK_WAIT_TIMEOUT_MS`; not otherwise used by the Java code or the bundled procedures |
| `fail-open` | `true` | Swallow repository failures and bypass Oracle temporarily |
| `fail-open-retry-interval` | `30s` | How long Oracle is bypassed after a failure |
| `cleanup-interval` | `60s` | Repeat interval of the per-cache `DBMS_SCHEDULER` job (minimum 1 s) |
| `cleanup-batch-size` | `100` | Rows per cleanup delete batch (procedure caps at 5000) |

Negative durations / sizes are rejected with `IllegalArgumentException`. The `io.micronaut.cache.oracle` package is disabled when `cache.enabled=false` (`package-info.java`).

## Beans

```mermaid
flowchart TD
    cfg["OracleCacheConfiguration<br/>per micronaut.caches.name"]
    dscfg["OracleCacheDataSourceConfiguration"]
    factory["OracleCacheFactory"]
    keyser["OracleKeySerializer"]
    cache["OracleSyncCache<br/>per cache"]
    entryRepo["OracleCacheEntryRepository"]
    statsRepo["OracleCacheStatsRepository"]
    init["OracleCacheSchemaInitializer<br/>ApplicationStartupEvent"]
    exec["OracleCacheSchemaExecutor"]
    flyway["OracleCacheFlywaySchemaMigrator<br/>requires Flyway class"]
    db["Oracle datasource"]

    factory --> keyser
    factory -->|"EachBean"| cache
    cfg --> cache
    cache --> entryRepo
    cache --> statsRepo
    cache --> keyser
    entryRepo --> db
    statsRepo --> db
    init --> exec
    exec --> flyway
    exec --> dscfg
    exec -->|"DriverManager JDBC"| db
    flyway --> db
```

- `OracleCacheFactory` (`cache-oracle/src/main/java/io/micronaut/cache/oracle/OracleCacheFactory.java`) builds the `OracleKeySerializer` from a cloned `SerdeRegistry` whose serialization config forces `sortPropertiesAlphabetically` and `writeSortedMapEntries`, so equal keys always produce identical JSON. It creates one `OracleSyncCache` per `OracleCacheConfiguration` with the `TaskExecutors.BLOCKING` executor and the application's `OracleJdbcJsonBinaryObjectMapper`.
- Both repositories are `@JdbcRepository(dialect = ORACLE, dataSource = "${micronaut.oracle.cache.datasource}")`; table and procedure names are resolved from `${micronaut.oracle.cache.prefix:MN}` placeholders.

## Keys and values

`OracleKeySerializer.serialize` turns the interceptor's key into a list of arguments (`ParametersKey` -> its parameters, `ZERO_ARG_KEY` -> empty list, otherwise a single element), encodes it as OSON bytes (`KEY_PAYLOAD`) and hashes it with SHA-256 (`KEY_HASH`, `RAW(32)`). The row id is `(CACHE_NAME, KEY_HASH)`. Values are OSON-encoded with the same mapper and decoded to the requested `Argument` type. Keys and values must therefore be serializable by Micronaut Serde.

## OracleSyncCache behaviour

`OracleSyncCache` (`cache-oracle/src/main/java/io/micronaut/cache/oracle/OracleSyncCache.java`) implements `SyncCache<OracleCacheEntryRepository>`; `getExecutorService()` returns the blocking executor, so async and reactive callers are offloaded.

- **Read** (`getBySerializedKey`): `findById`; if `EXPIRES_AT` is in the past, delete and report a miss; otherwise update `LAST_ACCESS_AT` and recompute `EXPIRES_AT` (the earlier of created + expire-after-write and now + expire-after-access), then decode.
- **Write, non-blocking**: `save`; on ORA-00001 (duplicate key) delete and save again. `putIfAbsent` returns the existing value on duplicate key.
- **Write, blocking**: call `<prefix>_CACHE_PUT_BLOCKING` with `insertOnly` 0 (`put`) or 1 (`putIfAbsent`). Accepted statuses: `INSERTED`, `UPDATED_PAYLOAD`, `UPDATED`, and for `putIfAbsent` `UPDATED_TIMESTAMP`; anything else raises `IllegalStateException`.
- `put(key, null)` deletes; `invalidateAll` runs `deleteByCacheName`.
- Expiry and size limits are enforced lazily on read and by the database cleanup job, not by the Java code. `runCleanup()` calls `<prefix>_CACHE_CLEANUP_CACHE` directly but is only invoked from tests.

### Fail-open circuit

When `fail-open=true`, any `RuntimeException` from a repository call is logged at debug level and sets `unavailableUntilNanos = now + fail-open-retry-interval`. Until then, every operation short-circuits: reads behave as unavailable (an atomic `get` simply calls the supplier), writes and invalidations are skipped. With `fail-open=false` the exception propagates to the `CacheInterceptor` and its `CacheErrorHandler`. Serialization and decoding errors always propagate.

### Statistics

If `record-stats=true`, hit/miss/put/invalidate deltas are sent asynchronously on the executor to `<prefix>_CACHE_UPDATE_STATS`; failures are logged and ignored. `getCacheInfo()` reports `blocking`, `failOpen`, `failOpenRetryIntervalMs`, `temporarilyUnavailable`, `cleanupIntervalSeconds`, `lockWaitTimeoutMs`, `entryCount` and `totalWeight` (from `countByCacheName` and the native `totalWeight` query).

## Schema initialization at startup

`OracleCacheSchemaInitializer` listens for `ApplicationStartupEvent` and exists only if an `OracleCacheSchemaMigrator` bean exists, i.e. only when Flyway is on the runtime classpath (`OracleCacheFlywaySchemaMigrator` is `@Requires(classes = Flyway.class)`). `OracleCacheSchemaExecutor.initializeSchemaNow()` then:

1. Verifies a `DataSource` bean with the configured name exists, and reads `datasources.<name>.url`, `username`, `password`, `driver-class-name` from the environment. It opens its **own** JDBC connections with `DriverManager` rather than using the pool.
2. Runs Flyway with locations `classpath:db/test-migration/oracle-cache` and `classpath:db/migration/oracle-cache`, history table `FLYWAY_SCHEMA_HISTORY_<PREFIX>`, placeholder `cachePrefix`, and `baselineOnMigrate` (version `0`) when the schema already has objects but no history table.
3. For each configured cache calls `<prefix>_CACHE_UPSERT_CONFIG` and `<prefix>_CACHE_REGISTER_CLEANUP_JOB`.

Without Flyway, nothing runs at startup; the schema must be applied externally from `cache-oracle/src/main/resources/db/migration/oracle-cache/V1__oracle_cache_schema.sql`. In that case no rows land in `<prefix>_CACHE_CONFIG` and no cleanup jobs are registered unless done manually (inferred from the code path; the guide only says to manage the schema externally).

## Operational requirements

From `src/main/docs/guide/oracle.adoc`: the datasource user needs privileges to create tables, indexes and procedures, and scheduler privileges for cleanup jobs. The guide recommends short datasource and driver timeouts so that the first failing probe of the fail-open circuit returns quickly.

## Caveat: shared `micronaut.caches` prefix

Both `OracleCacheConfiguration` and Caffeine's `DefaultCacheConfiguration` use `@EachProperty("micronaut.caches")`. If both modules are on the classpath, each configured name would produce a Caffeine and an Oracle `SyncCache` with the same name, which `DefaultCacheManager` rejects as a duplicate. This combination is not covered by tests in the repository.
