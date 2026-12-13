---
title: Interfaces
summary: What micronaut-cache publishes (io.micronaut.cache artifacts, caches management endpoint, config prefixes) and what it consumes (Micronaut modules, Caffeine, Ehcache, Hazelcast, Infinispan, Oracle).
order: 70
sources:
  - settings.gradle
  - gradle.properties
  - cache-core/build.gradle
  - cache-caffeine/build.gradle
  - cache-ehcache/build.gradle
  - cache-hazelcast/build.gradle
  - cache-infinispan/build.gradle
  - cache-oracle/build.gradle
  - cache-management/build.gradle
  - cache-management/src/main/java/io/micronaut/cache/management/CachesEndpoint.java
provides:
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-core"
    note: API, annotations and interceptor (artifact id inferred from standardized project names)
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-caffeine"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-ehcache"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-hazelcast"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-infinispan"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-oracle"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-noop"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-management"
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-bom"
  - kind: http-endpoint
    name: "GET /caches"
    note: Management endpoint, disabled by default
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
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-core"
    note: Optional, compileOnly
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "com.github.ben-manes.caffeine:caffeine"
  - kind: package
    name: "org.ehcache:ehcache"
  - kind: package
    name: "com.hazelcast:hazelcast"
  - kind: package
    name: "org.infinispan:infinispan-core"
  - kind: package
    name: "org.infinispan:infinispan-client-hotrod"
  - kind: package
    name: "io.micronaut.data:micronaut-data-jdbc"
  - kind: package
    name: "io.micronaut.flyway:micronaut-flyway"
    note: Optional, compileOnly
  - kind: package
    name: "javax.cache:cache-api"
    note: Optional JCache API
  - kind: datastore
    name: "MN_CACHE_ENTRY"
    note: Oracle table; prefix configurable via micronaut.oracle.cache.prefix
  - kind: datastore
    name: "MN_CACHE_CONFIG"
  - kind: datastore
    name: "MN_CACHE_STATS"
---

# Interfaces

Maven coordinates are derived from `projectGroup=io.micronaut.cache` and `useStandardizedProjectNames = true`; exact artifact ids and some third-party coordinates are resolved from version catalogs (`libs.managed.*`) and were not verified against published POMs.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.cache:micronaut-cache-*` | Core, caffeine, ehcache, hazelcast, infinispan, oracle, noop, management, bom | `settings.gradle`, `gradle.properties` |
| http-endpoint | `/caches` (GET, DELETE), `/caches/{name}`, `/caches/{name}/{key}` | `@Endpoint(id="caches", defaultEnabled=false)`; requires management endpoint configuration | `cache-management/src/main/java/io/micronaut/cache/management/CachesEndpoint.java` |
| other | Annotations `@Cacheable`, `@CachePut`, `@CacheInvalidate`, `@CacheConfig` | Java API consumed by applications | `cache-core/src/main/java/io/micronaut/cache/annotation/` |
| other | `CacheManager`, `SyncCache`, `AsyncCache`, `CacheKeyGenerator`, `CacheErrorHandler` | Extension points for custom backends | `cache-core/src/main/java/io/micronaut/cache/` |
| other | Configuration prefixes `micronaut.caches.*`, `ehcache.*`, `hazelcast.*`, `hazelcast.client`, `infinispan.client.hotrod`, `micronaut.oracle.cache` | Application configuration | `CacheConfiguration.java`, backend `configuration` packages |
| datastore | `<prefix>_CACHE_ENTRY/_CONFIG/_STATS` | Oracle tables owned by `cache-oracle`, with PL/SQL procedures and scheduler jobs | `cache-oracle/src/main/resources/db/migration/oracle-cache/V1__oracle_cache_schema.sql` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `micronaut-aop`, `micronaut-inject`, `micronaut-http` | `api` deps of core | `cache-core/build.gradle` |
| package | `micronaut-management`, `micronaut-validation`, `micronaut-reactor` | Endpoint support | `cache-management/build.gradle` |
| package | `micronaut-micrometer-core` | Optional metrics binders | `cache-core/build.gradle`, `cache-caffeine/build.gradle` |
| package | Caffeine, Ehcache (+clustered), Hazelcast, Infinispan core + Hot Rod | Native cache engines | backend `build.gradle` files |
| package | `micronaut-data-jdbc`, `ojdbc11`, `micronaut-jdbc-hikari`, Serde Jackson, Flyway (optional) | Oracle backend | `cache-oracle/build.gradle` |
| package | `javax.cache` API (`libs.cache.api`) | Optional JCache bridge | `cache-core/build.gradle` |
| datastore | Oracle database | JDBC datasource configured via `micronaut.oracle.cache` | `OracleCacheDataSourceConfiguration.java` |
| service | Hazelcast cluster, Infinispan server (Hot Rod), Ehcache Terracotta cluster | Remote backends, configured by `hazelcast.client`, `infinispan.client.hotrod`, `ehcache.cluster` | backend configuration classes |
| service | Micronaut discovery client | `CachingCompositeDiscoveryClient` wraps it when `io.micronaut.discovery.client` config exists | `cache-core/src/main/java/io/micronaut/cache/discovery/` |
