---
title: micrometer-core
summary: How micrometer-core builds the primary CompositeMeterRegistry, applies binders and filters, and exposes HTTP, JVM, pool and Netty metrics, @Timed/@Counted interceptors and the /metrics endpoint.
order: 20
sources:
  - micrometer-core/build.gradle.kts
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/MeterRegistryFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/management/endpoint/MetricsEndpoint.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/datasource/DataSourcePoolMetricsBinderFactory.java
---

# micrometer-core

Artifact `io.micronaut.micrometer:micronaut-micrometer-core` (name from the README Maven Central badge). Root package `io.micronaut.configuration.metrics`.

## Registry assembly

`MeterRegistryFactory` (`.../micrometer/MeterRegistryFactory.java`) defines:

- `compositeMeterRegistry(List<MeterRegistry>, List<MeterRegistryConfigurer>)`: `@Primary @Singleton`, closed on destroy. Adds every registry, then lets each applicable `MeterRegistryConfigurer` configure the composite and the individual registry.
- `meterRegistryConfigurer(Collection<MeterBinder>, Collection<MeterFilter>)`: returns a `CompositeMeterRegistryConfigurer` that applies all `MeterBinder` and `MeterFilter` beans.

So adding a metric source means publishing a `MeterBinder` bean; adding a filter means publishing a `MeterFilter` bean. The package-level `@Requires(property = "micronaut.metrics.enabled", notEquals = "false")` in `micrometer/package-info.java` gates the factory.

`CommonTagsConfigurer` applies tags from `micronaut.metrics.common-tags`/`tags` (see `CommonTagsCondition`); `ExportConfigurationProperties` holds `micronaut.metrics.export` and `micronaut.metrics.tags` as `Properties`.

## Binders

All gated by `@RequiresMetrics` and a `micronaut.metrics.binders.<x>.enabled` property (enabled unless set to `false`, except where noted).

| Package under `binder/` | Metrics | Gate |
|---|---|---|
| `jvm` | JVM memory, GC, threads | `.jvm.enabled` |
| `system` | uptime, processor, files | `.uptime.enabled`, `.processor.enabled`, `.files.enabled` |
| `logging` | Logback events (`MicronautLogbackMetrics`) | `.logback.enabled`, Logback on classpath |
| `web` | HTTP server/client request timers | `.web.enabled`, see below |
| `datasource` | JDBC pool metrics (`DataSourcePoolMetricsBinder`) | `.jdbc.enabled`, a `DataSourcePoolMetadata` bean |
| `r2dbc` | R2DBC pool metrics | `.r2dbc.enabled`, `ConnectionPool` class |
| `cache` | JCache (`JCacheMetricsBinder`) | `.cache.enabled`, `CacheManager` bean |
| `executor` | `ExecutorService` metrics | `.executor.enabled` |
| `grpc` | gRPC client/server interceptors | `.grpc.enabled`, `.grpc.server.enabled`, `.grpc.client.enabled` |
| `retry` | Micronaut Retry events | `.retry.enabled`, **default false** |
| `netty` | ByteBuf allocator, event loop group queues, channel handlers | `.netty.bytebuf-allocators.enabled` and `.netty.queues.enabled`, both **default false** |

`DataSourcePoolMetricsBinderFactory` defers binding: the per-datasource `MeterBinder` (`@EachBean(DataSourcePoolMetadata.class)`) queues its binding until `StartupEvent`, and the startup listener first forces creation of `MeterRegistry` beans so pool initialisation cannot trigger measured calls before the registry exists (see recent commits "Preserve per-datasource binders with deferred metadata providers").

### Web metrics

Config classes live in `binder/web/config` (`HttpMetricsConfig`, path `micronaut.metrics.binders.web`; `HttpServerMeterConfig` `.server`; `HttpClientMeterConfig` `.client`). `HttpMeterFilterFactory` creates per-server/client `MeterFilter`s when those properties exist. `ServerMetricsFilter`/`ClientMetricsFilter` record timers via `WebMetricsPublisher`; the older `ServerRequestMeterRegistryFilter` is deprecated for removal. The URI tag is the route template (`UNMATCHED_URI` when no route matched), keeping cardinality bounded; `.web.client-errors-uris.enabled` controls reporting URIs for client errors.

## AOP interceptors

`TimedInterceptor` (`@InterceptorBean(Timed.class)`) and `CountedInterceptor` implement Micrometer's `@Timed`/`@TimedSet`/`@Counted` for Micronaut beans, supporting reactive and `CompletionStage` return types. They depend on the mappers in `micrometer-annotation` and use HdrHistogram (a `compileOnly` dependency) for percentiles.

## Management endpoint

`MetricsEndpoint` (`@Endpoint("metrics")`, not sensitive by default):

- `listNames()` returns sorted meter names.
- `getMetricDetails(@Selector name, @Nullable List<String> tag)` returns measurements, available tags, description and base unit; `tag` values must be `key:value` (otherwise `UnsatisfiedArgumentException`). Returns `null` (404) when no meter matches. `MAX` statistics merge with max, others sum.

It takes `DataSource[]` only to ensure data sources (and thus their binders) are loaded.

## Other

`LoggingMeterRegistryFactory` provides a log-output registry enabled only by `micronaut.metrics.export.logging.enabled=true`. Interfaces are listed in [Interfaces](../interfaces.md).
