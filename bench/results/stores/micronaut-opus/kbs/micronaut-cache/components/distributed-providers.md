---
title: Ehcache, Hazelcast and Infinispan providers
summary: How cache-ehcache, cache-hazelcast and cache-infinispan create their native clients and caches, which configuration keys they read, how they pick embedded vs client mode, and their async behaviour.
order: 50
sources:
  - cache-ehcache/src/main/java/io/micronaut/cache/ehcache/EhcacheCacheFactory.java
  - cache-ehcache/src/main/java/io/micronaut/cache/ehcache/EhcacheSyncCache.java
  - cache-ehcache/src/main/java/io/micronaut/cache/ehcache/configuration/EhcacheCacheManagerConfiguration.java
  - cache-ehcache/src/main/java/io/micronaut/cache/ehcache/configuration/EhcacheConfiguration.java
  - cache-hazelcast/src/main/java/io/micronaut/cache/hazelcast/HazelcastFactory.java
  - cache-hazelcast/src/main/java/io/micronaut/cache/hazelcast/HazelcastCacheManager.java
  - cache-hazelcast/src/main/java/io/micronaut/cache/hazelcast/HazelcastClientConfiguration.java
  - cache-hazelcast/src/main/java/io/micronaut/cache/hazelcast/HazelcastMemberConfiguration.java
  - cache-hazelcast/src/main/java/io/micronaut/cache/hazelcast/condition/HazelcastConfigResourceCondition.java
  - cache-infinispan/src/main/java/io/micronaut/cache/infinispan/InfinispanCacheFactory.java
  - cache-infinispan/src/main/java/io/micronaut/cache/infinispan/InfinispanCacheManager.java
  - cache-infinispan/src/main/java/io/micronaut/cache/infinispan/InfinispanHotRodClientConfiguration.java
  - cache-infinispan/src/main/java/io/micronaut/cache/infinispan/MicronautExecutorFactory.java
---

# Ehcache, Hazelcast and Infinispan providers

These three modules adapt a third-party cache product to the `SyncCache` SPI from [Cache core](cache-core.md). They differ mainly in how caches come into existence:

| Module | Artifact | Third-party library (managed version) | Caches created | `DynamicCacheManager` | Module switch |
|---|---|---|---|---|---|
| `cache-ehcache` | `micronaut-cache-ehcache` | `org.ehcache:ehcache`, `org.ehcache:ehcache-clustered` (3.12.0) | Only those configured under `ehcache.caches.*` | No | `ehcache.enabled` |
| `cache-hazelcast` | `micronaut-cache-hazelcast` | `com.hazelcast:hazelcast` (5.7.0) | Any name, as Hazelcast `IMap` | `HazelcastCacheManager` | `hazelcast.enabled` |
| `cache-infinispan` | `micronaut-cache-infinispan` | `org.infinispan:infinispan-core`, `infinispan-client-hotrod` (16.3.0) | Any name, via `getOrCreateCache` on the server | `InfinispanCacheManager` | `infinispan.enabled` |

Module switches are `@Requires(property = ..., notEquals = "false")` on each module's `package-info.java`.

## Ehcache

### Bean wiring

`EhcacheCacheFactory` (`cache-ehcache/src/main/java/io/micronaut/cache/ehcache/EhcacheCacheFactory.java`) produces:

- a `StatisticsService` (`DefaultStatisticsService`, stopped on shutdown),
- a `CacheManagerBuilder` from `EhcacheCacheManagerConfiguration.getBuilder()` using that statistics service,
- an initialised `org.ehcache.CacheManager` (closed on shutdown),
- one `EhcacheSyncCache` per `EhcacheConfiguration` (`@EachBean`), created with `cacheManager.createCache(name, builder)`.

### Configuration

| Prefix | Class | Keys |
|---|---|---|
| `ehcache` | `EhcacheCacheManagerConfiguration` | `default-size-of-max-object-size` (readable bytes), `storage-path` (enables persistence), `cluster.uri`, `cluster.default-server-resource` |
| `ehcache.cluster.resource-pools.<name>` | `EhcacheClusterResourcePoolConfiguration` | `max-size`, `server-resource` |
| `ehcache.caches.<name>` | `EhcacheConfiguration` | `key-type`, `value-type` (default `java.io.Serializable`), `heap.max-size` / `heap.max-entries` / `heap.size-of-max-object-size`, `offheap.max-size`, `disk.max-size` / `disk.segments`, `clustered-dedicated.max-size` / `server-resource`, `clustered-shared.server-resource` |

If no resource pool is configured, a heap pool of 100 entries (`DEFAULT_MAX_ENTRIES`) is used. Setting `ehcache.cluster.uri` configures `ClusteringServiceConfigurationBuilder.cluster(uri).autoCreate(...)`, which connects to a Terracotta server; the URI value is application configuration.

### Behaviour

`EhcacheSyncCache` returns the IO executor from `getExecutorService()`, so its async view (`DelegatingAsyncCache`) offloads every operation to `TaskExecutors.IO`. Caches not configured under `ehcache.caches` are unknown: `DefaultCacheManager` throws unless another module provides a `DynamicCacheManager`.

## Hazelcast

### Choosing member vs client mode

`HazelcastFactory` (`cache-hazelcast/src/main/java/io/micronaut/cache/hazelcast/HazelcastFactory.java`) has four `HazelcastInstance` factory methods; which one fires depends on beans and resource files:

```mermaid
flowchart TD
    start["HazelcastInstance needed"]
    files{"hazelcast*.xml / .yml<br/>on classpath or file system?"}
    clientProp{"hazelcast.client.* configured?"}
    clientCfg["HazelcastClientConfiguration<br/>(ClientConfig bean)"]
    memberCfg["HazelcastMemberConfiguration<br/>(Config bean)"]
    newClient["HazelcastClient.newHazelcastClient(clientConfig)"]
    newMember["Hazelcast.newHazelcastInstance(config)<br/>embedded member"]
    clientFile{"hazelcast-client.xml/yml?"}
    fileClient["HazelcastClient.newHazelcastClient()"]
    fileMember["Hazelcast.newHazelcastInstance()"]

    start --> files
    files -->|"no"| clientProp
    clientProp -->|"yes"| clientCfg --> newClient
    clientProp -->|"no"| memberCfg --> newMember
    files -->|"yes"| clientFile
    clientFile -->|"yes"| fileClient
    clientFile -->|"no, hazelcast.xml/yml"| fileMember
```

- `HazelcastConfigResourceCondition` checks `hazelcast-client.xml`, `hazelcast-client.yml`, `hazelcast.xml`, `hazelcast.yml` with and without `classpath:`. The property-based configuration classes only activate when none of these exist.
- `HazelcastMemberConfiguration` (`@ConfigurationProperties("hazelcast")`, `@Requires(missingProperty = "hazelcast.client")`) has no required property, so with the module on the classpath and no other configuration the application starts an **embedded Hazelcast member**.
- `HazelcastClientConfiguration` (`hazelcast.client`) exposes `network.*` (`smart-routing`, `connection-timeout`, `addresses`, `redo-operation`, outbound ports), `network.socket.*`, `connection-retry.*` (`initial-backoff-millis`, `max-backoff-millis`), plus `instance-name`, `cluster-name`, `labels`, `properties`, `user-context`.
- Both configuration classes accept `config`: a path to a Hazelcast XML/YAML file. When set, the factory writes it to the system property `hazelcast.client.config` / `hazelcast.config` and lets Hazelcast load that file, ignoring the bean's other settings.
- Applications can also supply their own `Config` or `ClientConfig` bean.

### Caches

`HazelcastCacheManager` is a `DynamicCacheManager<IMap<Object,Object>>`: every cache name maps to `hazelcastInstance.getMap(name)`, wrapped in `HazelcastSyncCache` (extends `AbstractMapBasedSyncCache`; `put` uses `IMap.set`). `async()` returns `HazelcastAsyncCache`, which uses Hazelcast's native async methods (`getAsync`, ...) and completes the returned futures on the IO executor. Map size, eviction and TTL are therefore configured in Hazelcast's own configuration, not under `micronaut.caches`.

## Infinispan

### Client creation

`InfinispanCacheFactory` builds a singleton `RemoteCacheManager` (Hot Rod client, closed on shutdown) from `InfinispanHotRodClientConfiguration.getBuilder()`:

1. If `infinispan.client.hotrod.config-file` (default `classpath:hotrod-client.properties`) resolves, its properties are loaded into the builder.
2. If no server host is set, `127.0.0.1` is used.
3. Unless `infinispan.client.hotrod.async-executor-factory.factory-class` is set, the async executor factory is `MicronautExecutorFactory`, which hands Infinispan the Micronaut `TaskExecutors.IO` executor.

Supported keys under `infinispan.client.hotrod` (`InfinispanHotRodClientConfiguration.java`): top-level builder options (`add-cluster`, `add-servers`, `balancing-strategy`, `connection-timeout`, `force-return-values`, `key-size-estimate`, `marshaller`, `add-context-initializer`, `protocol-version`, `socket-timeout`, `tcp-no-delay`, `tcp-keep-alive`, `value-size-estimate`, `max-retries`, `batch-size`), `server.host` / `server.port`, `statistics.*`, `connection-pool.*`, `async-executor-factory.factory-class`, `security.authentication.*` and `security.ssl.*`. Credentials belong in application configuration; none are defined here.

### Caches

`InfinispanCacheManager.getCache(name)` calls `remoteCacheManager.administration().getOrCreateCache(name, new ConfigurationBuilder().build())`, i.e. it **creates the cache on the remote server** with a default configuration if absent. The cache is wrapped in `InfinispanSyncCache` (extends `AbstractMapBasedSyncCache`), whose `async()` returns `InfinispanAsyncCache` built on `RemoteCache` async operations.

### Dependency constraints

`cache-infinispan/build.gradle` pins `jackson-core` (catalog version `2.22.3`, plus an `implementation` constraint on `2.21.4`) because Infinispan's protostream pulls a version affected by GHSA-r7wm-3cxj-wff9.

## Testing

All three modules run the shared `AbstractSyncCacheSpec` / `AbstractAsyncCacheSpec` from `cache-tck`, and all three declare Testcontainers (Spock) as a test dependency for running servers in containers; tests receive `hazelcastVersion` / `infinispanVersion` as system properties from the module build files.
