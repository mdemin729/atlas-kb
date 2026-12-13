---
title: Built-in binders and HTTP metrics
summary: Inventory of the metric sources in micrometer-core (JVM, system, executors, JDBC/R2DBC pools, JCache, Logback, Netty, gRPC, retry, HTTP server/client) with their enable flags, metric names and activation rules.
order: 40
sources:
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/jvm/JvmMeterRegistryBinderFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/system/SystemMeterRegistryBinderFactoryFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/executor/ExecutorServiceMetricsBinder.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/datasource/DataSourcePoolMetricsBinderFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/datasource/DataSourcePoolMetricsBinder.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/r2dbc/R2dbcPoolMetricsBinderFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/cache/JCacheMetricsBinder.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/logging/LogbackMeterRegistryBinderFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/netty/NettyEventLoopGroupMetricsContributor.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/netty/NettyMetricsPipelineBinder.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/netty/ByteBufAllocatorMetricsBinder.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/grpc/GrpcMetricsListenerFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/retry/RetryMetricsBinder.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/ServerMetricsFilter.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/ClientMetricsFilter.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/WebMetricsHelper.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/HttpMeterFilterFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/WebMetricsServerCondition.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/config/HttpMetricsConfig.java
---

# Built-in binders and HTTP metrics

All binders live in `micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/`. Every one is gated by `@RequiresMetrics` (metrics enabled and a `MeterRegistry` bean present) plus a flag under `micronaut.metrics.binders`. They attach to the registry in one of three ways:

- **`MeterBinder` beans** — bound by `CompositeMeterRegistryConfigurer` when the composite registry is created (see [Core](core.md#building-the-composite-registry)).
- **`BeanCreatedEventListener`s** — instrument a Micronaut bean (executor, cache manager, Netty customizer registry) as it is created.
- **Filters / interceptors / event listeners** — record per-request or per-event metrics.

## Inventory

| Binder | Flag (`micronaut.metrics.binders.` + …) | Default | Extra requirement | Meters |
|---|---|---|---|---|
| `JvmMeterRegistryBinderFactory` | `jvm.enabled` | on | — | Micrometer `JvmGcMetrics`, `JvmMemoryMetrics`, `JvmThreadMetrics`, `ClassLoaderMetrics` (`jvm.*`) |
| `SystemMeterRegistryBinderFactoryFactory` | `uptime.enabled`, `processor.enabled`, `files.enabled` | on | — | `UptimeMetrics`, `ProcessorMetrics`, `FileDescriptorMetrics` |
| `LogbackMeterRegistryBinderFactory` | `logback.enabled` | on | Logback `Logger` class | `logback.events` with `level` tag (`MicronautLogbackMetrics`) |
| `ExecutorServiceMetricsBinder` | `executor.enabled` | on | — | Micrometer `ExecutorServiceMetrics` per executor bean + `executor` timer tagged `name` |
| `NettyEventLoopGroupMetricsContributor` | `executor.enabled` | on | Netty `EventLoopGroup` class | `executor.queued`, `executor.pool.size` per event loop group |
| `DataSourcePoolMetricsBinderFactory` | `jdbc.enabled` | on | `DataSourcePoolMetadata` beans (micronaut-jdbc) | `jdbc.connections.active`/`max`/`min`/`usage` tagged `name` |
| `R2dbcPoolMetricsBinderFactory` | `r2dbc.enabled` | on | `io.r2dbc.pool.ConnectionPool` class, `ConnectionFactory` beans | `R2dbcPoolMetricsBinder` pool gauges tagged with datasource name |
| `JCacheMetricsBinder` | `cache.enabled` | on | `javax.cache.CacheManager` bean | Micrometer `JCacheMetrics` per cache |
| `GrpcMetricsListenerFactory` | `grpc.enabled`, `grpc.server.enabled`, `grpc.client.enabled` | on | gRPC `ServerInterceptor` / `ClientInterceptor` classes | Micrometer `MetricCollectingServerInterceptor` / `MetricCollectingClientInterceptor` beans |
| `RetryMetricsBinder` | `retry.enabled` | **off** | Micronaut retry classes | `micronaut.retry.attempt.total` counter tagged `method_description`, `declaring_type` |
| `NettyMetricsPipelineBinder` | `netty.channels.enabled` | **off** | `EmbeddedServer` class | `netty.channel.count`, `netty.channel.byte`, `netty.channel.time` (`ChannelMetricsHandler`) |
| Instrumented event loop factories + `InstrumentedTaskQueueInterceptor` | `netty.queues.enabled` | **off** | NIO / Epoll / KQueue transports | `netty.queue.size`, `netty.queue.wait.time`, `netty.queue.execution.time`, `netty.queue.global.*` |
| `ByteBufAllocatorMetricsBinder` | `netty.bytebuf-allocators.enabled` | **off** | Netty `ByteBufAllocator` | `netty.alloc.*` gauges for pooled/unpooled default allocators; kinds selected by `netty.bytebuf-allocators.metrics` |
| `ServerMetricsFilter` | `web.enabled` | on | `WebMetricsServerCondition` | `http.server.requests` timer |
| `ClientMetricsFilter` | `web.enabled` | on | `WebMetricsClientCondition` | `http.client.requests` timer |

## Non-obvious behaviour

### Executor instrumentation unwraps and wraps

`ExecutorServiceMetricsBinder` (`micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/executor/ExecutorServiceMetricsBinder.java:69`) unwraps nested Micronaut `InstrumentedExecutorService`s to reach the real executor, skips `java.util.concurrent.ThreadPerTaskExecutor` (virtual threads, which Micrometer cannot measure), lets an `ExecutorServiceMetricsContributor` take over if one `supports` it (the Netty contributor does for `EventLoopGroup`), and otherwise binds `ExecutorServiceMetrics` and returns a wrapper that times every submitted task with the `executor` timer.

### Deferred binding to avoid startup deadlocks

Two binders delay their work until `StartupEvent`:

- `DataSourcePoolMetricsBinderFactory` creates one `MeterBinder` per `DataSourcePoolMetadata` bean via `@EachBean`, but the binder only queues a `Runnable` until startup. On `StartupEvent` it first resolves all `MeterRegistry` beans ("Finish registry creation before pool initialization can make measured HTTP calls") and then runs the queued bindings. The metadata is looked up lazily through `BeanProvider.find(null)`, so a datasource whose pool metadata is unavailable is skipped rather than failing.
- `NettyEventLoopGroupMetricsContributor` queues event loop groups created during context initialisation and binds them after resolving all registries at startup, looping because resolving a registry can itself create more event loop groups. Bindings are never performed while holding the lock.

Both exist because registry creation (e.g. a CloudWatch or OTLP client) can create HTTP clients and event loops, which would otherwise re-enter registry creation.

### JDBC pool gauges

`DataSourcePoolMetricsBinder` only registers a gauge if the metadata returns a non-null value for it, so pools that do not report `min` or `usage` simply lack those meters.

## HTTP request metrics

```mermaid
flowchart LR
    req["Incoming request"]
    sf["ServerMetricsFilter<br/>@ServerFilter micronaut.metrics.http.path"]
    helper["WebMetricsHelper"]
    reg["Primary MeterRegistry"]
    cf["ClientMetricsFilter<br/>@ClientFilter micronaut.metrics.http.client.path"]
    mf["HttpMeterFilterFactory<br/>percentiles / SLOs / histogram"]

    req -->|"@RequestFilter stores start nanos"| sf
    sf -->|"@ResponseFilter"| helper
    cf -->|"@ResponseFilter or exception"| helper
    helper -->|"timer http.server.requests / http.client.requests"| reg
    mf -->|"MeterFilter bean"| reg
```

- `ServerMetricsFilter` (`micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/ServerMetricsFilter.java`) runs in `ServerFilterPhase.METRICS`, matches `${micronaut.metrics.http.path:/**}`, stores `System.nanoTime()` as a request attribute, and on response records the timer. The `uri` tag is the matched route template (`UriRouteMatch`), falling back to the URI-template attribute, then `UNMATCHED_URI`.
- `ClientMetricsFilter` matches `${micronaut.metrics.http.client.path:/**}`, uses only the `URI_TEMPLATE` request attribute (so non-templated client calls get no route path), and adds a `serviceId` tag; a service ID beginning with `/` is reported as `embedded-server`. It also records on exceptions.
- Tags from `WebMetricsHelper`: `method`, `status`, `uri`, `exception`, optional `serviceId`. 3xx responses get `uri=REDIRECTION`, 404 gets `NOT_FOUND`; when `web.client-errors-uris.enabled=false` other 4xx become `UNAUTHORIZED` (401) or `BAD_REQUEST` to cap cardinality. Paths are normalised (duplicate and trailing slashes removed, empty → `root`).
- `HttpMeterFilterFactory` adds a `MeterFilter` for `http.server.requests` and/or `http.client.requests` when `micronaut.metrics.binders.web.server` / `.client` are configured, applying `percentiles`, `histogram`, `min`, `max` and `slos` (seconds, converted to nanoseconds) from `HttpServerMeterConfig` / `HttpClientMeterConfig`.

### Interaction with observation-http

`WebMetricsServerCondition` and `WebMetricsClientCondition` return false when the corresponding `ObservationServerFilter` / `ObservationClientFilter` class is present unless `micrometer.observation.http.server.enabled` / `.client.enabled` is explicitly `false`. In other words, adding `micronaut-micrometer-observation-http` replaces these filters; the observation filters produce observations of the same names (`http.server.requests`, `http.client.requests`) which become timers through the meter observation handler. See [Observation](observation.md).

### Deprecated classes

`ServerRequestMeterRegistryFilter`, `ClientRequestMetricRegistryFilter` and `WebMetricsPublisher` are `@Deprecated(forRemoval = true, since = "5.9")` reactive-publisher-based predecessors of the filters above and are kept only for binary compatibility.
