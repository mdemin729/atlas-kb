---
title: redis-lettuce-core (connections, configuration, health)
summary: How micronaut-redis-lettuce-core turns redis.* configuration into Lettuce RedisClient, RedisClusterClient, connection, pool and health-indicator beans, including named servers and typed codecs.
order: 30
sources:
  - redis-lettuce-core/build.gradle
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/
  - redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/health/
  - redis-lettuce-core/src/main/resources/META-INF/native-image/io.micronaut.redis/redis-lettuce/native-image.properties
---

# redis-lettuce-core (connections, configuration, health)

`redis-lettuce-core` (artifact `io.micronaut.redis:micronaut-redis-lettuce-core`) is the foundation every other module depends on. It contains no Redis command logic of its own: its job is to read `redis.*` configuration and register Lettuce objects (`io.lettuce.core:lettuce-core`, exposed as an `api` dependency in `redis-lettuce-core/build.gradle`) as Micronaut beans with the right lifecycle. Everything lives in the package `io.micronaut.configuration.lettuce` (plus `.health`).

## Responsibilities

- Bind configuration: the default server (`redis`), named servers (`redis.servers.<name>`), the optional connection pool (`redis.pool`) and health settings (`redis.health`).
- Choose a topology: standalone, master/replica, or cluster, depending on which properties are present.
- Create `RedisClient` / `RedisClusterClient`, `StatefulRedisConnection` / `StatefulRedisClusterConnection`, `StatefulRedisPubSubConnection` and optional `AsyncPool` beans, closing them on shutdown.
- Provide the default `RedisCodec<String,String>` and register extra connection beans for user-supplied codecs.
- Customise Lettuce `ClientResources` (thread pools, Micrometer latency metrics).
- Contribute a `HealthIndicator` named `redis`.
- Offer `RedisConnectionUtil`, the internal lookup helper used by the cache, session and pub/sub modules.

## Class inventory

| Class | Kind | Role |
|---|---|---|
| `RedisSetting` | constants | Property names: `redis`, `redis.uri`, `redis.uris`, `redis.replica-uris`, `redis.servers`, `redis.cache`, `redis.caches`, `redis.pool`, `redis.read-from` (`RedisSetting.java:23`) |
| `AbstractRedisConfiguration` | config base | Extends Lettuce `RedisURI`; adds `uri`, `uris`, `replicaUris`, `readFrom`, `ioThreadPoolSize`, `computationThreadPoolSize`, `name`, `password` alias. Defaults host `localhost`, default port |
| `RedisConfigurationWithUriSettings` | config base (package-private) | Remembers explicitly set timeout, database, ssl, startTls, verifyPeer and credentials, and re-applies them to `uri`/`uris`/`replicaUris` |
| `DefaultRedisConfiguration` | `@ConfigurationProperties("redis")`, `@Primary` | Default server; active only if some `redis` property exists and `redis.enabled` is not `false` |
| `NamedRedisServersConfiguration` | `@EachProperty("redis.servers")` | One bean per named server |
| `RedisCommandLatencyRecorderConfiguration` (+ `Default…`, `Named…`) | nested config | `metrics.command-latency-recorder` under the default or a named server |
| `DefaultRedisCodecFactory` | `@Factory` | `@Primary RedisCodec<String,String>` = `StringCodec.UTF8` |
| `AbstractRedisClientFactory` | base factory | Builds `RedisClient` from URI or the config itself; applies `ClientResourcesMutator`s |
| `DefaultRedisClientFactory` | `@Factory` | Standalone / master-replica beans; disabled when `redis.uris` is set |
| `DefaultRedisClusterClientFactory` | `@Factory` | Cluster beans; requires `redis.uris` |
| `NamedRedisClientFactory` | `@Factory`, `@EachBean` | Client, connection and pub/sub connection per named server |
| `TopLevelRedisConnectionRegistrar` / `TopLevelRedisClusterConnectionRegistrar` | `@Context` beans | Register typed connection beans for unqualified custom codecs (since 7.2.0) |
| `TypedRedisConnectionBeanDefinition` | `RuntimeBeanDefinition` | Primary, order `-100`, only a candidate for parameterised requests |
| `DefaultRedisConnectionPoolConfiguration` | `@ConfigurationProperties("redis.pool")` | `min-idle`, `max-idle`, `max-total`; active only if `redis.pool.enabled=true` |
| `RedisConnectionPoolFactory` | `@Factory` | `AsyncPool<StatefulRedisConnection<K,V>>` or `AsyncPool<StatefulRedisClusterConnection<K,V>>` |
| `ClientResourcesMutator` | SPI interface | `mutate(ClientResources.Builder, AbstractRedisConfiguration)` |
| `ThreadPoolClientResourceMutator` | mutator | Applies `io-thread-pool-size` / `computation-thread-pool-size` |
| `MetricsClientResourceMutator` | mutator | Adds `MicrometerCommandLatencyRecorder`; requires a `MeterRegistry` bean |
| `RedisConnectionUtil` | `@Internal` helper | Named-or-default lookups and opening `byte[]` connections |
| `health.RedisHealthIndicator` | `HealthIndicator` | PINGs every active client |
| `health.RedisHealthIndicatorConfiguration` | `@ConfigurationProperties("redis.health")` | `reuse-connection` |

## Topology selection

Which factory is active is decided entirely by `@Requires` conditions:

```mermaid
flowchart TD
  start["redis.* present and redis.enabled != false"] --> uris{"redis.uris set?"}
  uris -->|"yes"| cluster["DefaultRedisClusterClientFactory<br/>RedisClusterClient + StatefulRedisClusterConnection"]
  uris -->|"no"| replicas{"redis.uri and redis.replica-uris set?"}
  replicas -->|"yes"| mr["DefaultRedisClientFactory<br/>MasterReplica.connect, StatefulRedisMasterReplicaConnection"]
  replicas -->|"no"| standalone["DefaultRedisClientFactory<br/>RedisClient.connect, StatefulRedisConnection"]
  start --> named["redis.servers.NAME entries"]
  named --> namedf["NamedRedisClientFactory<br/>@Named beans per server"]
```

- **Cluster** (`DefaultRedisClusterClientFactory.java:45`): requires `redis.uris`; throws `ConfigurationException("Redis URIs must be specified")` if the list is empty. The connection applies `read-from` if configured. A `StatefulRedisClusterPubSubConnection` bean is exposed by casting the pub/sub connection (`DefaultRedisClusterClientFactory.java:131`).
- **Master/replica** (`DefaultRedisClientFactory.java:74`): when both `redis.uri` and `redis.replica-uris` are set, the connection is `MasterReplica.connect(client, codec, replicaUris + uri)` with `read-from` applied.
- **Standalone**: `redisClient.connect(codec)`.
- **Named servers** (`NamedRedisClientFactory.java:47`): mirrors the above per name, but always uses `RedisClient` (a named server is never a `RedisClusterClient`). A `RedisCodec` or `ClientResources` bean qualified with the server name overrides the default for that server.

All client beans use `preDestroy = "shutdown"` and connection beans `preDestroy = "close"`.

## Configuration binding quirk: URI plus separate settings

`AbstractRedisConfiguration` is itself a `RedisURI`, so properties such as `redis.timeout` or `redis.ssl` are bound onto the configuration object. When `redis.uri` is also set, the client is created from that separate `RedisURI`, which would silently ignore those properties. `RedisConfigurationWithUriSettings` (`RedisConfigurationWithUriSettings.java:31`) fixes this by recording each explicitly set value (timeout, database, ssl, startTls, verify mode, credentials) and rebuilding every URI returned by `getUri()`, `getUris()` and `getReplicaUris()` with them, plus the client name. This is why `redis.password` / `redis.authentication` work alongside `redis.uri` (see `src/main/docs/guide/config.adoc`).

## Codecs and typed connections

The default codec is `StringCodec.UTF8` (`DefaultRedisCodecFactory.java:34`). A user can:

1. Declare a `@Primary RedisCodec` to replace the default for all default beans.
2. Declare a `@Named("foo") RedisCodec` to use it for the named server `foo`.
3. Declare an unqualified, non-primary `RedisCodec<K,V>`. Since 7.2.0, `TopLevelRedisConnectionRegistrar` (standalone/master-replica) or `TopLevelRedisClusterConnectionRegistrar` (cluster) iterates codec bean definitions at startup and registers singleton `StatefulRedisConnection<K,V>` (or `StatefulRedisClusterConnection<K,V>`) and `StatefulRedisPubSubConnection<K,V>` beans for those type arguments (`TopLevelRedisConnectionRegistrar.java:56`).

`TypedRedisConnectionBeanDefinition` explains the design: the default factories produce generic `StatefulRedisConnection<K,V>` beans that match any parameterisation, and the standalone one is `@Primary`, so a request for `StatefulRedisConnection<byte[],byte[]>` would otherwise get the String connection. The typed definition is also primary but has order `-100` so it wins, and it refuses raw (unparameterised) requests so those still get the default connection (`TypedRedisConnectionBeanDefinition.java:80`). The registrars close the connections they create in `@PreDestroy`.

## Connection pool

`RedisConnectionPoolFactory` (since 7.0.0) is active only with `redis.pool.enabled=true` and a `DefaultRedisConfiguration`. It creates a Lettuce `BoundedAsyncPool` with `wrapConnections=false`, so callers must call `pool.release(conn)` themselves (`RedisConnectionPoolFactory.java:82`). Pool creation blocks (`join()`) during bean creation. The same `redis.pool.enabled` flag also switches the cache module to `RedisConnectionPoolCache` (see [Cache module](cache.md)).

## ClientResources customisation

Both default factories and the named factory accept an optional `@Primary ClientResources` bean and a list of `ClientResourcesMutator` beans. The resources are `mutate()`d (or a fresh builder is used) and every mutator is applied before `build()` (`AbstractRedisClientFactory.java:103`). Two mutators ship:

- `ThreadPoolClientResourceMutator` — always present; applies thread-pool sizes if set.
- `MetricsClientResourceMutator` — only with a `MeterRegistry` bean (Micrometer is `compileOnly`). It picks the default recorder configuration for the server named `default` (`Environment.DEFAULT_NAME`) or the named one, then installs `MicrometerCommandLatencyRecorder` (`MetricsClientResourceMutator.java:51`).

Note that `AbstractRedisClientFactory.configureClientResources` always returns a built `ClientResources`, so in practice clients are always created with explicit resources.

## Health indicator

`RedisHealthIndicator` (`redis-lettuce-core/src/main/java/io/micronaut/configuration/lettuce/health/RedisHealthIndicator.java:58`) requires `HealthIndicator` on the classpath (`micronaut-management` is `compileOnly`) and is disabled by `redis.health.enabled=false`. For every active `RedisClient` and `RedisClusterClient` bean registration it:

1. Optionally (`redis.health.reuse-connection=true`) reuses the existing named-or-default connection bean; otherwise opens a fresh connection.
2. Sends a reactive `PING` with a 3 s timeout and 3 retries on the `io` executor.
3. Reports `UP` on `PONG`, else `DOWN` with details; results are aggregated under the name `redis`, per-client entries are named `redis(<bean name>)`.
4. Closes the connection it opened.

The client arrays are injected in the constructor deliberately so clients exist before the first health check (comment at `RedisHealthIndicator.java:76`).

## RedisConnectionUtil

`RedisConnectionUtil` (`@Internal`, `RedisConnectionUtil.java:46`) is the glue the other modules use:

| Method | Used by | Behaviour |
|---|---|---|
| `findNamedOrDefaultBean` | health, util itself | Bean named after the server, else the unqualified bean |
| `findClient` | cache pool factory | Prefers `RedisClusterClient`, then `RedisClient` |
| `findRedisConnection` | — | Prefers cluster connection, then standalone |
| `openBytesRedisConnection` | `RedisCache`, `RedisSessionStore`, `RedisPubSubPublisher` | Opens a new `ByteArrayCodec` connection; honours master/replica and `read-from` of the **default** configuration |
| `openBytesRedisPubSubConnection` | `RedisPubSubListenerRegistry` | Opens a new `byte[]` pub/sub connection |

Because these methods open new connections rather than reusing the String connection bean, each cache, the session store, the publisher and each listener connection hold their own Lettuce connections.

## GraalVM native image

`native-image.properties` marks Reactor `Mono`/`Flux`, `Publishers` and `PublisherInterceptedMethod` for run-time initialisation. All modules run `micronaut-graal` as an annotation processor. See [Development](../development.md) for the native test suite.
