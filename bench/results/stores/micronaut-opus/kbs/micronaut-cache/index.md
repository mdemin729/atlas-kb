---
title: Micronaut Cache
summary: Micronaut library providing declarative caching (@Cacheable, @CachePut, @CacheInvalidate) with pluggable Caffeine, Ehcache, Hazelcast, Infinispan, Oracle, JCache and no-op backends plus a caches management endpoint.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - src/main/docs/guide/toc.yml
---

# Micronaut Cache

Micronaut Cache (`micronaut-projects/micronaut-cache`, version `6.2.0`, Maven group `io.micronaut.cache`) is the caching module of the Micronaut framework. Applications annotate bean methods with `@Cacheable`, `@CachePut` and `@CacheInvalidate`; an AOP interceptor in `micronaut-cache-core` turns those annotations into reads, writes and invalidations against named caches, for synchronous, `CompletionStage` and Reactive Streams return types alike.

The storage behind each named cache is supplied by a provider module chosen by putting it on the classpath: Caffeine (in-memory, the usual default), Ehcache 3 (heap/off-heap/disk tiers, optional Terracotta clustering), Hazelcast 5 (embedded member or client), Infinispan (Hot Rod client), Oracle Database (persistent tables and PL/SQL procedures, new in 6.2.0), any JSR-107 JCache provider, or a no-op manager to switch caching off. An optional management endpoint (`/caches`) shows cache statistics and lets operators invalidate entries.

The repository is a multi-module Gradle library build. Nothing in it runs as a standalone service. Its code runs inside the host Micronaut application and talks to whichever external cache server or database the chosen provider needs. Redis and MicroStream caching are described in the user guide but are implemented in other Micronaut repositories.

**Main technologies:** Java (modules), Groovy/Spock and Kotlin (tests), Gradle with Micronaut build plugins, Micronaut 5 core (AOP, DI, management), Project Reactor, Caffeine, Ehcache, Hazelcast, Infinispan, Micronaut Data JDBC + Flyway + Oracle JSON (OSON) serde, Micrometer, GraalVM native image.

## Context

```mermaid
flowchart LR
    app["Micronaut application"]
    subgraph repo["micronaut-cache (in-process library)"]
        core["micronaut-cache-core<br/>annotations + interceptor + SPI"]
        prov["Provider modules"]
        mgmt["micronaut-cache-management<br/>/caches endpoint"]
    end
    hz["Hazelcast"]
    ispn["Infinispan server"]
    tc["Terracotta"]
    ora["Oracle Database"]
    ops["Operator"]

    app --> core
    core --> prov
    prov --> hz
    prov --> ispn
    prov --> tc
    prov --> ora
    ops -->|"HTTP"| mgmt
    mgmt --> core
```

## Pages

- [Architecture](architecture.md) - Module structure of micronaut-cache - core cache abstraction plus pluggable provider modules - with context and component diagrams, key design decisions and directory mapping.
- [Interfaces](interfaces.md) - Everything crossing the micronaut-cache boundary - published io.micronaut.cache Maven artifacts, the caches management endpoint, Oracle tables/procedures it owns, and consumed libraries, servers and configuration keys.
- [Cache core](components/cache-core.md) - The cache-core module - @Cacheable/@CachePut/@CacheInvalidate semantics, CacheInterceptor behaviour per return type, the SyncCache/AsyncCache/CacheManager SPI, key generation, error handlers, JCache and discovery-client caching.
- [Caffeine provider](components/caffeine.md) - The cache-caffeine module - default in-memory provider; how micronaut.caches.* config becomes Caffeine caches, dynamic caches, weighers/removal listeners, metrics binding and the GraalVM native-image feature.
- [Ehcache, Hazelcast and Infinispan providers](components/distributed-providers.md) - How cache-ehcache, cache-hazelcast and cache-infinispan create their native clients and caches, which configuration keys they read, how they pick embedded vs client mode, and their async behaviour.
- [Oracle provider](components/oracle.md) - The cache-oracle module (new in 6.2.0) - persistent cache on Oracle Database via Micronaut Data JDBC; datasource selection, key hashing, fail-open circuit, blocking writes, expiry, stats and startup schema migration.
- [Data model (Oracle cache schema)](data-model.md) - Tables, indexes, PL/SQL procedures and scheduler jobs created by the cache-oracle Flyway migration, their Java entity mappings, and the eviction algorithm of the cleanup procedure.
- [Management endpoint and no-op cache](components/management-and-noop.md) - The cache-management module's caches endpoint (GET/DELETE /caches, /caches/{name}, /caches/{name}/{key}) and the cache-noop module that disables caching via noop-cache.enabled.
- [Runtime flows](flows.md) - Sequence diagrams for the main runtime scenarios - synchronous @Cacheable hit/miss, reactive @Cacheable on an async provider, @CacheInvalidate/@CachePut writes, Oracle fail-open reads and Oracle schema initialization at startup.
- [Development](development.md) - How to build and test micronaut-cache - Gradle convention plugins, version catalog, the cache-tck spec suite, per-language and native/Python test suites, Testcontainers needs, CI workflows and release publishing.
