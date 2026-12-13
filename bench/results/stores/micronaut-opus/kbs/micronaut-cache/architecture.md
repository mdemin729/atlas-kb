---
title: Architecture
summary: Module structure of micronaut-cache - core cache abstraction plus pluggable provider modules - with context and component diagrams, key design decisions and directory mapping.
order: 10
sources:
  - settings.gradle
  - build.gradle
  - gradle/libs.versions.toml
  - cache-core/src/main/java/io/micronaut/cache/DefaultCacheManager.java
  - cache-core/src/main/java/io/micronaut/cache/SyncCache.java
  - cache-core/src/main/java/io/micronaut/cache/interceptor/CacheInterceptor.java
  - cache-caffeine/build.gradle
  - cache-oracle/build.gradle
---

# Architecture

## What kind of system this is

`micronaut-cache` (Gradle root project `cache-parent`, group `io.micronaut.cache`, version `6.2.0` in `gradle.properties`) is a **library**, not a deployable service. It is a multi-module Gradle build that publishes a set of Maven artifacts which a Micronaut application adds to its classpath. At run time the code executes inside the host application's Micronaut `ApplicationContext`; there is no process, HTTP server or database owned by this repository.

The library has two halves:

1. A **cache abstraction** (`cache-core`): the `@Cacheable` / `@CachePut` / `@CacheInvalidate` annotations, the AOP `CacheInterceptor` that implements them, and the `SyncCache` / `AsyncCache` / `CacheManager` SPI.
2. **Provider modules** that implement the SPI on top of a concrete cache technology: Caffeine (in-process), Ehcache (in-process / Terracotta cluster), Hazelcast and Infinispan (distributed), Oracle Database (persistent), a no-op provider, and a JCache (JSR-107) adapter that lives in core.

## Context view

```mermaid
flowchart LR
    app["Micronaut application<br/>(annotated beans)"]
    subgraph lib["micronaut-cache artifacts (in-process)"]
        core["micronaut-cache-core"]
        providers["Provider modules<br/>caffeine / ehcache / hazelcast /<br/>infinispan / oracle / noop"]
        mgmt["micronaut-cache-management"]
    end
    hz["Hazelcast cluster<br/>(embedded member or remote)"]
    ispn["Infinispan server<br/>(Hot Rod protocol)"]
    tc["Terracotta server<br/>(Ehcache clustered)"]
    ora["Oracle Database<br/>(via Micronaut Data JDBC datasource)"]
    ops["Operator / monitoring tool"]
    micrometer["Micrometer MeterRegistry"]

    app -->|"method calls intercepted"| core
    core -->|"SyncCache / AsyncCache SPI"| providers
    providers -->|"IMap ops"| hz
    providers -->|"RemoteCache ops"| ispn
    providers -->|"cluster URI"| tc
    providers -->|"JDBC + PL/SQL procedures"| ora
    ops -->|"GET / DELETE /caches"| mgmt
    mgmt --> core
    providers -->|"cache metrics"| micrometer
```

Which external systems are involved depends entirely on which provider module the application includes. With only `micronaut-cache-caffeine` there are no external systems at all.

## Component view

```mermaid
flowchart TD
    bom["cache-bom<br/>(platform BOM)"]
    core["cache-core<br/>annotations, CacheInterceptor,<br/>CacheManager, JCache adapter,<br/>discovery-client cache"]
    caffeine["cache-caffeine"]
    ehcache["cache-ehcache"]
    hazelcast["cache-hazelcast"]
    infinispan["cache-infinispan"]
    oracle["cache-oracle"]
    noop["cache-noop"]
    management["cache-management"]
    tck["cache-tck<br/>(Spock specs)"]
    suites["test-suite-* modules"]

    caffeine --> core
    ehcache --> core
    hazelcast --> core
    infinispan --> core
    oracle --> core
    noop --> core
    management --> core
    tck --> core
    hazelcast -.->|"tests"| tck
    ehcache -.->|"tests"| tck
    infinispan -.->|"tests"| tck
    oracle -.->|"tests"| tck
    suites -.->|"tests"| caffeine
    suites -.->|"tests"| hazelcast
```

Every provider depends on `cache-core` via `api projects.micronautCacheCore` (for example `cache-caffeine/build.gradle`). Providers do not depend on each other. Details of each part:

| Module | Responsibility | Page |
|---|---|---|
| `cache-core` | Annotations, interceptor, SPI, `DefaultCacheManager`, JCache adapter, discovery cache | [Cache core](components/cache-core.md) |
| `cache-caffeine` | Default in-memory provider, dynamic caches, Micrometer binder, GraalVM feature | [Caffeine provider](components/caffeine.md) |
| `cache-ehcache`, `cache-hazelcast`, `cache-infinispan` | Providers for Ehcache 3, Hazelcast 5, Infinispan Hot Rod | [Ehcache, Hazelcast and Infinispan](components/distributed-providers.md) |
| `cache-oracle` | Persistent provider on Oracle Database with Flyway schema and PL/SQL procedures | [Oracle provider](components/oracle.md), [Data model](data-model.md) |
| `cache-noop`, `cache-management` | Disable-caching manager; `caches` management endpoint | [No-op cache and management endpoint](components/management-and-noop.md) |
| `cache-tck`, `test-suite-*` | Shared Spock specifications and documentation example suites | [Development](development.md) |

## Key design decisions

### One synchronous SPI, async derived from it

Providers implement `SyncCache<C>` (`cache-core/src/main/java/io/micronaut/cache/SyncCache.java`). The async view comes from `SyncCache.async()`: by default it wraps the sync cache in `DelegatingAsyncBlockingCache` (same thread) or, if `getExecutorService()` returns an executor, in `DelegatingAsyncCache` that offloads calls. Blocking providers (Ehcache, Oracle) return an executor; providers with native async APIs (Hazelcast `IMap.getAsync`, Infinispan `RemoteCache`) override `async()` instead. This keeps the provider contract small while letting the interceptor handle `CompletionStage` and Reactive Streams return types uniformly.

### Caches are beans, resolved by name

`DefaultCacheManager` (`cache-core/src/main/java/io/micronaut/cache/DefaultCacheManager.java`) collects every `SyncCache` bean at startup into a name-keyed map and rejects duplicate names with a `ConfigurationException`. Providers create one `SyncCache` bean per configured cache with `@EachProperty` / `@EachBean` (Caffeine, Ehcache, Oracle). For unknown names it falls back to an optional `DynamicCacheManager` bean (Caffeine, Hazelcast, Infinispan provide one) — injected lazily through `BeanProvider` so a distributed client is not created until first needed. Alternative managers replace the default with `@Replaces(DefaultCacheManager.class)`: `JCacheManager` when a `javax.cache.CacheManager` bean exists, `NoOpCacheManager` when `noop-cache.enabled=true`.

### Activation by classpath and conditions

There is no central switch. Each module activates through Micronaut `@Requires` conditions, mostly declared on `package-info.java`: `hazelcast.enabled`, `infinispan.enabled`, `ehcache.enabled`, `cache.enabled` (Oracle package), `micronaut.jcache.enabled`, `micronaut.cache.dynamic`. Including a provider module is the main way to select a backend.

### Failure handling is pluggable

`CacheErrorHandler` decides whether a cache failure is rethrown or swallowed; the default (`DefaultCacheErrorHandler`) rethrows, and `AsyncCacheErrorHandler` (named `async`) logs and swallows errors from `async = true` operations. The Oracle provider additionally implements its own *fail-open* circuit (see [Oracle provider](components/oracle.md)).

### Optional integrations are `compileOnly`

Micrometer, `micronaut-management`, the JCache API, GraalVM SVM and Flyway are `compileOnly` in the module build files, so the corresponding beans (`CaffeineCacheMetricsBinder`, `JCacheMetricsBinder`, `CaffeineFeature`, `OracleCacheFlywaySchemaMigrator`) only activate if the application brings those libraries.

## Directory layout

| Path | Contents |
|---|---|
| `cache-core/`, `cache-caffeine/`, `cache-ehcache/`, `cache-hazelcast/`, `cache-infinispan/`, `cache-oracle/`, `cache-noop/`, `cache-management/` | Published library modules (`src/main/java`, tests in `src/test/groovy` or `src/test/java`) |
| `cache-bom/` | Bill of materials (`io.micronaut.build.internal.bom` plugin) |
| `cache-tck/` | Reusable Spock specs `AbstractSyncCacheSpec`, `AbstractAsyncCacheSpec` (`cache-tck/src/main/groovy/io/micronaut/cache/tck/`) |
| `test-suite-caffeine-{java,groovy,kotlin,python,native}/`, `test-suite-hazelcast-{java,groovy,kotlin,python}/` | Guide examples executed as tests per language |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.cache-*` |
| `src/main/docs/guide/` | AsciiDoc user guide (`toc.yml`) |
| `gradle/libs.versions.toml` | Version catalog of managed third-party libraries |
| `.github/workflows/` | CI, release, GraalVM and Python workflows |
