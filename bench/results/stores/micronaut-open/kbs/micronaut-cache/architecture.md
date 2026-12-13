---
title: Architecture
summary: Module structure of micronaut-cache, how the cache-core abstraction and AOP interceptor relate to the Caffeine, Ehcache, Hazelcast, Infinispan, Oracle and NoOp backends, and key design decisions.
order: 10
sources:
  - settings.gradle
  - cache-core/build.gradle
  - cache-core/src/main/java/io/micronaut/cache/interceptor/CacheInterceptor.java
  - cache-core/src/main/java/io/micronaut/cache/CacheManager.java
  - cache-caffeine/src/main/java/io/micronaut/cache/caffeine/DefaultDynamicCacheManager.java
---

# Architecture

`micronaut-cache` (Gradle root `cache-parent`, group `io.micronaut.cache` per `gradle.properties`) is a multi-module library set. It adds declarative caching (`@Cacheable`, `@CachePut`, `@CacheInvalidate`) to Micronaut applications and ships several interchangeable cache backends.

## Context

```mermaid
flowchart LR
    app["Micronaut application<br/>(annotated beans)"]
    subgraph lib["micronaut-cache modules"]
        core["cache-core"]
        backends["backend modules"]
        mgmt["cache-management"]
    end
    mn["Micronaut core<br/>(AOP, inject, http, reactor)"]
    micro["micronaut-micrometer"]
    ext["Hazelcast cluster /<br/>Infinispan server /<br/>Ehcache Terracotta /<br/>Oracle database"]
    ops["Operator (HTTP /caches endpoint)"]
    app --> core
    core --> backends
    lib --> mn
    backends --> ext
    backends -.->|"optional metrics"| micro
    ops --> mgmt
    mgmt --> core
```

## Modules

| Module | Responsibility |
|---|---|
| `cache-core` | API (`Cache`, `SyncCache`, `AsyncCache`, `CacheManager`, `DynamicCacheManager`), annotations, `CacheInterceptor`, key generation, error handlers, JCache adapter, discovery-client cache. See [cache-core](components/cache-core.md). |
| `cache-caffeine` | Default in-memory backend on Caffeine; dynamic caches; GraalVM feature; Micrometer binder. |
| `cache-ehcache` | Ehcache 3 backend with heap/offheap/disk/clustered tiers. |
| `cache-hazelcast` | Hazelcast member or client backend. |
| `cache-infinispan` | Infinispan embedded and Hot Rod client backend. |
| `cache-oracle` | Oracle database-backed cache (Micronaut Data JDBC, Flyway/manual schema). See [oracle cache](components/cache-oracle.md). |
| `cache-noop` | Disables caching (`noop-cache.enabled=true`). |
| `cache-management` | `/caches` management endpoint. |
| `cache-bom` | Maven BOM for the modules. |
| `cache-tck` | Shared test kit used by backend tests (not inspected in detail). |
| `test-suite-*` | Groovy/Java/Kotlin/Python/native test apps for Caffeine and Hazelcast. |

Backends depend on `cache-core`; they do not depend on each other. Build logic lives in `buildSrc/` convention plugins (`io.micronaut.build.internal.cache-module`, `cache-test-suite*`).

## Request path

`CacheInterceptor` is a `@InterceptorBean(CacheAnnotation.class)` AOP `MethodInterceptor` at `InterceptPhase.CACHE`. It resolves a `CacheManager`, then dispatches by return type: synchronous, `CompletionStage`, or reactive `Publisher`. See [flows](flows.md).

## Design decisions

- **Backend pluggability via beans**: the interceptor only knows `CacheManager`/`SyncCache`/`AsyncCache`. Each backend registers its own `CacheManager` and is gated by `@Requires` (for example `ehcache.enabled`, `hazelcast.enabled`, `infinispan.enabled`, `cache.enabled` for Oracle; all `notEquals false`).
- **Sync-first API**: `CacheManager.getCache` returns `SyncCache`; `.async()` gives an `AsyncCache`. Backends without native async wrap sync caches (`DelegatingAsyncCache`, `DelegatingAsyncBlockingCache`).
- **Optional integrations are `compileOnly`**: JCache, Micrometer and management in `cache-core/build.gradle` are activated only if present (`@Requires(classes = ...)`, `@Requires(configuration = ...)`).
- **Dynamic caches**: Caffeine's `DefaultDynamicCacheManager` creates caches on demand unless `micronaut.cache.dynamic=false`.
- **Shared configuration prefix** `micronaut.caches.<name>` (`CacheConfiguration.PREFIX`) is reused by Caffeine and Oracle; Ehcache uses `ehcache.*`, Hazelcast `hazelcast.*`, Infinispan `infinispan.client.hotrod`.

## Directory layout

```
cache-<backend>/src/main/java/io/micronaut/cache/<backend>/   backend code
cache-core/src/main/java/io/micronaut/cache/                  API, annotation, interceptor, jcache, discovery
buildSrc/                                                     convention plugins
test-suite-*/                                                 documentation-snippet test apps
src/main/docs/guide/                                          user guide (toc.yml)
.github/workflows/                                            CI
```

See [development](development.md), [interfaces](interfaces.md).
