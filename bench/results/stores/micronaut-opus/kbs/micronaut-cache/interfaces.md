---
title: Interfaces
summary: Everything crossing the micronaut-cache boundary - published io.micronaut.cache Maven artifacts, the caches management endpoint, Oracle tables/procedures it owns, and consumed libraries, servers and configuration keys.
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - cache-core/build.gradle
  - cache-caffeine/build.gradle
  - cache-ehcache/build.gradle
  - cache-hazelcast/build.gradle
  - cache-infinispan/build.gradle
  - cache-oracle/build.gradle
  - cache-management/build.gradle
  - cache-management/src/main/java/io/micronaut/cache/management/CachesEndpoint.java
  - cache-oracle/src/main/resources/db/migration/oracle-cache/V1__oracle_cache_schema.sql
provides:
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-core"
    note: Cache annotations, CacheInterceptor and SyncCache/AsyncCache/CacheManager SPI
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-caffeine"
    note: Default in-memory Caffeine provider
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-ehcache"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-hazelcast"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-infinispan"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-oracle"
    note: New in 6.2.0
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-noop"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-management"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-bom"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-tck"
    note: Spock specs for verifying cache providers
  - kind: http-endpoint
    name: "GET /caches"
    note: Management endpoint, disabled by default (endpoints.caches.enabled)
  - kind: http-endpoint
    name: "GET /caches/{name}"
  - kind: http-endpoint
    name: "GET /caches/{name}/{key}"
  - kind: http-endpoint
    name: "DELETE /caches"
  - kind: http-endpoint
    name: "DELETE /caches/{name}"
  - kind: http-endpoint
    name: "DELETE /caches/{name}/{key}"
  - kind: datastore
    name: "MN_CACHE_ENTRY"
    note: Oracle table; MN is the default configurable prefix
  - kind: datastore
    name: "MN_CACHE_CONFIG"
  - kind: datastore
    name: "MN_CACHE_STATS"
consumes:
  - kind: package
    name: "io.micronaut:micronaut-aop"
  - kind: package
    name: "io.micronaut:micronaut-inject"
  - kind: package
    name: "io.micronaut:micronaut-http"
  - kind: package
    name: "io.micronaut:micronaut-management"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-core"
    note: Optional (compileOnly) metrics binders
  - kind: package
    name: "javax.cache:cache-api"
    note: Optional (compileOnly) JCache adapter
  - kind: package
    name: "com.github.ben-manes.caffeine:caffeine"
  - kind: package
    name: "org.ehcache:ehcache"
  - kind: package
    name: "org.ehcache:ehcache-clustered"
  - kind: package
    name: "com.hazelcast:hazelcast"
  - kind: package
    name: "org.infinispan:infinispan-core"
  - kind: package
    name: "org.infinispan:infinispan-client-hotrod"
  - kind: package
    name: "com.fasterxml.jackson.core:jackson-core"
    note: Version constraint only, in cache-infinispan
  - kind: package
    name: "io.micronaut.data:micronaut-data-jdbc"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-hikari"
  - kind: package
    name: "com.oracle.database.jdbc:ojdbc11"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-oracle-jdbc-json"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson"
  - kind: package
    name: "io.micronaut.flyway:micronaut-flyway"
    note: Optional (compileOnly) Oracle schema migration
  - kind: package
    name: "org.flywaydb:flyway-database-oracle"
    note: Optional (compileOnly)
  - kind: package
    name: "org.graalvm.nativeimage:svm"
    note: compileOnly, for CaffeineFeature
  - kind: service
    name: "Hazelcast cluster"
    note: Embedded member or remote cluster via hazelcast.client
  - kind: service
    name: "Infinispan Hot Rod server"
    note: Default host 127.0.0.1
  - kind: service
    name: "Terracotta server"
    note: Only when ehcache.cluster.uri is set
  - kind: datastore
    name: "Oracle Database"
    note: Via datasource named by micronaut.oracle.cache.datasource
---

# Interfaces

`micronaut-cache` is a library: everything it "provides" is consumed by being on a Micronaut application's classpath, and everything it "consumes" is reached from inside that application process. See [Architecture](architecture.md) for how the modules relate.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.cache:micronaut-cache-core` | Annotations `@Cacheable`, `@CachePut`, `@CacheInvalidate`, `@CacheConfig`; `CacheInterceptor`; SPI `SyncCache`, `AsyncCache`, `CacheManager`, `DynamicCacheManager`, `CacheErrorHandler`, `CacheKeyGenerator`; JCache adapter; discovery-client cache | `cache-core/build.gradle`, `gradle.properties` (`projectGroup`), `settings.gradle` (`useStandardizedProjectNames`) |
| package | `io.micronaut.cache:micronaut-cache-caffeine` | `DefaultSyncCache`, `DefaultDynamicCacheManager`, `CaffeineCacheMetricsBinder`, `CaffeineFeature` | `cache-caffeine/build.gradle` |
| package | `io.micronaut.cache:micronaut-cache-ehcache` | `EhcacheCacheFactory`, `EhcacheSyncCache`, `ehcache.*` configuration | `cache-ehcache/build.gradle` |
| package | `io.micronaut.cache:micronaut-cache-hazelcast` | `HazelcastFactory`, `HazelcastCacheManager`, `hazelcast.*` / `hazelcast.client.*` configuration | `cache-hazelcast/build.gradle` |
| package | `io.micronaut.cache:micronaut-cache-infinispan` | `InfinispanCacheFactory`, `InfinispanCacheManager`, `infinispan.client.hotrod.*` configuration | `cache-infinispan/build.gradle` |
| package | `io.micronaut.cache:micronaut-cache-oracle` | `OracleSyncCache`, repositories, schema initializer, `micronaut.oracle.cache.*` configuration | `cache-oracle/build.gradle` |
| package | `io.micronaut.cache:micronaut-cache-noop` | `NoOpCacheManager` (`noop-cache.enabled=true`) | `cache-noop/build.gradle` |
| package | `io.micronaut.cache:micronaut-cache-management` | `CachesEndpoint` | `cache-management/build.gradle` |
| package | `io.micronaut.cache:micronaut-cache-bom` | Bill of materials for the above | `cache-bom/build.gradle` |
| package | `io.micronaut.cache:micronaut-cache-tck` | `AbstractSyncCacheSpec`, `AbstractAsyncCacheSpec` for provider implementations; built with the same module plugin as the libraries (whether external provider repositories use it is not determined from this repository) | `cache-tck/build.gradle.kts` |
| http-endpoint | `GET /caches` | All caches and their `CacheInfo`; endpoint id `caches`, `defaultEnabled = false` | `cache-management/src/main/java/io/micronaut/cache/management/CachesEndpoint.java:65` |
| http-endpoint | `GET /caches/{name}` | One cache's info | `CachesEndpoint.java:85` |
| http-endpoint | `GET /caches/{name}/{key}` | One entry (`String` key) | `CachesEndpoint.java:103` |
| http-endpoint | `DELETE /caches` | Invalidate all caches | `CachesEndpoint.java:120` |
| http-endpoint | `DELETE /caches/{name}` | Invalidate one cache | `CachesEndpoint.java:137` |
| http-endpoint | `DELETE /caches/{name}/{key}` | Invalidate one key | `CachesEndpoint.java:154` |
| datastore | `MN_CACHE_ENTRY`, `MN_CACHE_CONFIG`, `MN_CACHE_STATS` | Oracle tables owned by `cache-oracle`; `MN` is the default of `micronaut.oracle.cache.prefix` | `cache-oracle/src/main/resources/db/migration/oracle-cache/V1__oracle_cache_schema.sql` |
| datastore | `MN_CACHE_UPSERT_CONFIG`, `MN_CACHE_UPDATE_STATS`, `MN_CACHE_CLEANUP_CACHE`, `MN_CACHE_REGISTER_CLEANUP_JOB`, `MN_CACHE_PUT_BLOCKING` | PL/SQL procedures in the same migration | same file |
| other | `DBMS_SCHEDULER` jobs `MN_CACHE_CLEANUP_<CACHE_NAME>` | One periodic cleanup job per configured Oracle cache | same file, `MN_CACHE_REGISTER_CLEANUP_JOB` |
| datastore | `FLYWAY_SCHEMA_HISTORY_MN` | Flyway history table per prefix | `cache-oracle/src/main/java/io/micronaut/cache/oracle/schema/OracleCacheFlywaySchemaMigrator.java` |

Endpoint paths assume Micronaut's default management base path; the actual prefix depends on the host application's `endpoints.all.path`.

## Consumes

### Libraries

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-aop`, `micronaut-inject`, `micronaut-http` | `api` of core | `cache-core/build.gradle` |
| package | `io.projectreactor:reactor-core` | Reactive handling in interceptor and endpoint | `cache-core/build.gradle` (`mn.reactor`) |
| package | `io.micronaut:micronaut-management` | `api` of management; `compileOnly` in core | `cache-management/build.gradle` |
| package | `io.micronaut.validation:micronaut-validation` | `@NotBlank` selectors | `cache-management/build.gradle` |
| package | `io.micronaut.micrometer:micronaut-micrometer-core` | Optional metrics binders | `cache-core/build.gradle`, `cache-caffeine/build.gradle` |
| package | `javax.cache:cache-api` | Optional JCache adapter | `cache-core/build.gradle` |
| package | `com.github.ben-manes.caffeine:caffeine` | 3.3.0 | `gradle/libs.versions.toml` |
| package | `org.ehcache:ehcache`, `org.ehcache:ehcache-clustered` | 3.12.0 | `cache-ehcache/build.gradle` |
| package | `com.hazelcast:hazelcast` | 5.7.0 | `cache-hazelcast/build.gradle` |
| package | `org.infinispan:infinispan-core`, `org.infinispan:infinispan-client-hotrod` | 16.3.0; plus `jackson-core` constraint | `cache-infinispan/build.gradle` |
| package | `io.micronaut:micronaut-json-core`, `io.micronaut.data:micronaut-data-jdbc`, `io.micronaut.sql:micronaut-jdbc-hikari`, `com.oracle.database.jdbc:ojdbc11`, `io.micronaut.serde:micronaut-serde-oracle-jdbc-json`, `io.micronaut.serde:micronaut-serde-jackson` | Oracle provider runtime | `cache-oracle/build.gradle` |
| package | `io.micronaut.flyway:micronaut-flyway`, `org.flywaydb:flyway-database-oracle` | `compileOnly`; schema migration runs only if the application adds them | `cache-oracle/build.gradle` |
| package | `org.graalvm.nativeimage:svm` | `compileOnly` for `CaffeineFeature` | `cache-caffeine/build.gradle` |

Maven coordinates for catalog aliases (`mn.*`, `mnSql.ojdbc11`, ...) are resolved by the imported Micronaut catalogs and are not spelled out in this repository; the names above follow Micronaut's published coordinates.

### External systems

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | Hazelcast cluster | Embedded member by default, or remote cluster via `hazelcast.client.network.addresses` / `hazelcast-client.xml` | `cache-hazelcast/src/main/java/io/micronaut/cache/hazelcast/HazelcastFactory.java` |
| service | Infinispan Hot Rod server | `infinispan.client.hotrod.server.host` (default `127.0.0.1`), or `hotrod-client.properties`; caches created on demand | `cache-infinispan/src/main/java/io/micronaut/cache/infinispan/InfinispanHotRodClientConfiguration.java` |
| service | Terracotta server | Only when `ehcache.cluster.uri` is set | `cache-ehcache/src/main/java/io/micronaut/cache/ehcache/configuration/EhcacheCacheManagerConfiguration.java` |
| datastore | Oracle Database | Through the Micronaut datasource named by `micronaut.oracle.cache.datasource`; schema init also opens direct JDBC connections from `datasources.<name>.url/username/password` | `cache-oracle/src/main/java/io/micronaut/cache/oracle/schema/OracleCacheSchemaExecutor.java` |
| other | `javax.cache.CacheManager` bean | Any JSR-107 provider supplied by the application | `cache-core/src/main/java/io/micronaut/cache/jcache/JCacheManager.java` |
| other | `MeterRegistry` bean | Micrometer registry from micronaut-micrometer | `CaffeineCacheMetricsBinder.java`, `JCacheMetricsBinder.java` |
| other | `ExecutorService` named `io` / `blocking` | Micronaut task executors | `CacheInterceptor.java`, `OracleCacheFactory.java` |

### Configuration keys read

| Prefix / key | Module | Purpose |
|---|---|---|
| `micronaut.caches.<name>.*` | core, caffeine, oracle | Per-cache settings |
| `micronaut.caches.discovery-client.enabled` | core | Discovery-client cache toggle |
| `micronaut.cache.dynamic` | caffeine | Dynamic cache creation toggle |
| `micronaut.jcache.enabled` | core | JCache adapter toggle |
| `micronaut.metrics.binders.cache.enabled` | core, caffeine | Metrics binder toggle |
| `noop-cache.enabled` | noop | Enable `NoOpCacheManager` |
| `endpoints.caches.enabled`, `endpoints.caches.sensitive` | management | Endpoint exposure |
| `ehcache.enabled`, `ehcache.*`, `ehcache.caches.<name>.*`, `ehcache.cluster.*` | ehcache | Ehcache setup |
| `hazelcast.enabled`, `hazelcast.*`, `hazelcast.client.*` | hazelcast | Member/client setup |
| `infinispan.enabled`, `infinispan.client.hotrod.*` | infinispan | Hot Rod client setup (includes `security.authentication.*` credentials - values belong to the application) |
| `cache.enabled` | oracle | Disables the `io.micronaut.cache.oracle` package |
| `micronaut.oracle.cache.datasource`, `micronaut.oracle.cache.prefix` | oracle | Datasource and SQL prefix |
| `datasources.<name>.url`, `.username`, `.password`, `.driver-class-name` | oracle | Read directly for schema initialization |

Resource files looked up: `hazelcast.xml`, `hazelcast.yml`, `hazelcast-client.xml`, `hazelcast-client.yml` (classpath or file system), `hotrod-client.properties` (classpath, configurable).
