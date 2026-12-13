---
title: micronaut-cache overview
summary: Micronaut library set providing @Cacheable/@CachePut/@CacheInvalidate caching with pluggable Caffeine, Ehcache, Hazelcast, Infinispan, Oracle and NoOp backends and a caches management endpoint.
order: 0
sources:
  - settings.gradle
  - README.md
  - cache-core/build.gradle
---

# micronaut-cache

`micronaut-cache` (version 6.2.0, group `io.micronaut.cache`) adds declarative caching to Micronaut applications. Annotating a bean method with `@Cacheable`, `@CachePut` or `@CacheInvalidate` makes an AOP interceptor (`CacheInterceptor`) read from or write to a named cache, for synchronous, `CompletionStage` and reactive return types.

The cache storage is pluggable: each backend is a separate Gradle module implementing the `CacheManager`/`SyncCache`/`AsyncCache` contracts from `cache-core`. Included are in-memory Caffeine, Ehcache, Hazelcast, Infinispan, an Oracle-database-backed cache, and a no-op cache. An optional `caches` management endpoint inspects and invalidates caches at runtime.

Technologies: Java, Gradle (with `buildSrc` convention plugins), Micronaut AOP/DI, Reactor, Micrometer (optional), JCache (optional), GraalVM native image; test suites in Java, Groovy, Kotlin and Python.

```mermaid
flowchart LR
    app["Micronaut application"] --> core["cache-core<br/>annotations + CacheInterceptor"]
    core --> caffeine["cache-caffeine"]
    core --> ehcache["cache-ehcache"]
    core --> hazelcast["cache-hazelcast"]
    core --> infinispan["cache-infinispan"]
    core --> oracle["cache-oracle"]
    core --> noop["cache-noop"]
    mgmt["cache-management"] --> core
    oracle --> db["Oracle database"]
    hazelcast --> hz["Hazelcast cluster"]
    infinispan --> ispn["Infinispan server"]
```

## Pages

- [Architecture](architecture.md) - modules, dependencies, design decisions, directory layout.
- [Interfaces](interfaces.md) - published artifacts, management endpoint, configuration prefixes, consumed libraries and datastores.
- [cache-core](components/cache-core.md) - API, annotations, interceptor, key generation, JCache and discovery integration.
- [Cache backends](components/cache-backends.md) - Caffeine, Ehcache, Hazelcast, Infinispan, NoOp and management endpoint compared.
- [cache-oracle](components/cache-oracle.md) - Oracle-backed cache: tables, PL/SQL procedures, schema bootstrap.
- [Runtime flows](flows.md) - cache hit/miss through the interceptor and management endpoint operations.
- [Development](development.md) - build, tests, CI and publishing.
