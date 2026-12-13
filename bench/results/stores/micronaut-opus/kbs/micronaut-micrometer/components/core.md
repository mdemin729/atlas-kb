---
title: Core module (micrometer-core)
summary: How micrometer-core builds the primary CompositeMeterRegistry, applies configurers, filters, binders and common tags, implements @Timed/@Counted and serves the metrics endpoint.
order: 30
sources:
  - micrometer-core/build.gradle.kts
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/MeterRegistryFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/ExportConfigurationProperties.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/aggregator/MeterRegistryConfigurer.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/aggregator/CompositeMeterRegistryConfigurer.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/aggregator/AbstractMethodTagger.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/annotation/RequiresMetrics.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/annotation/MetricOptions.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/util/MetricOptionsUtil.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/common/tags/CommonTagsConfigurer.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/common/tags/CommonTagsCondition.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/intercept/TimedInterceptor.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/intercept/CountedInterceptor.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/management/endpoint/MetricsEndpoint.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/logging/LoggingMeterRegistryFactory.java
---

# Core module (micrometer-core)

Artifact `io.micronaut.micrometer:micronaut-micrometer-core`. Every registry module depends on it with `api` scope (`buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-registry.gradle`). This page covers the registry plumbing, method annotations and the `metrics` endpoint; the built-in metric sources are described in [Binders](binders.md).

## Packages

| Package (under `micrometer-core/src/main/java/io/micronaut/configuration/metrics/`) | Contents |
|---|---|
| `micrometer` | `MeterRegistryFactory`, `ExportConfigurationProperties` and the property-prefix constants |
| `micrometer/intercept` | `TimedInterceptor`, `CountedInterceptor` |
| `micrometer/logging` | `LoggingMeterRegistryFactory` (opt-in `LoggingMeterRegistry`) |
| `aggregator` | `MeterRegistryConfigurer` SPI, `CompositeMeterRegistryConfigurer`, `AbstractMethodTagger` SPI |
| `annotation` | `@RequiresMetrics`, `@MetricOptions` |
| `common/tags` | `CommonTagsConfigurer`, `CommonTagsCondition` |
| `management/endpoint` | `MetricsEndpoint` |
| `binder/*` | Metric sources (see [Binders](binders.md)) |
| `util` | `MetricOptionsUtil` |

## Building the composite registry

`MeterRegistryFactory` (`micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/MeterRegistryFactory.java`) produces two beans:

1. **`CompositeMeterRegistry`** — `@Primary @Singleton`, closed on shutdown (`@Bean(preDestroy = "close")`). It receives `List<MeterRegistry>` (every backend registry created by the registry modules) and `List<MeterRegistryConfigurer<MeterRegistry>>`. If the list of registries is empty it adds a `SimpleMeterRegistry`, so an application with only `micrometer-core` still gets an in-memory registry that the `/metrics` endpoint can read. For every registry it:
   - adds it to the composite;
   - runs every configurer whose `getType()` is assignable from `CompositeMeterRegistry` against the composite;
   - runs every configurer whose `getType()` is assignable from the registry's class against that registry.

   Note from the loop structure (lines 70-83): composite-level configurers are invoked once per child registry, not once overall.
2. **`MeterRegistryConfigurer<CompositeMeterRegistry>`** — a `CompositeMeterRegistryConfigurer` built from all `MeterBinder` and `MeterFilter` beans. Its `configure` adds the filters first ("so that subsequent operations are appropriately filtered") and then calls `binder.bindTo(registry)` for each binder. Its order is `LOWEST_PRECEDENCE`.

Because the composite is `@Primary`, every `MeterRegistry` injection point in the application and in this library resolves to it.

### Extension points

| SPI | How to use |
|---|---|
| `MeterRegistryConfigurer<T extends MeterRegistry>` | Register a bean; `configure(T)` runs for registries of type `T`, `supports(T)` can narrow further, `getOrder()` controls ordering |
| `MeterBinder` bean | Any bean of this Micrometer type is bound to the composite registry |
| `MeterFilter` bean | Any bean of this Micrometer type is added to the composite's config before binders run |
| `AbstractMethodTagger` | `@Indexed` abstract class; implement `buildTags(MethodInvocationContext)` to add tags to `@Timed` / `@Counted` meters |

### Common tags

`CommonTagsConfigurer` (`micrometer-core/src/main/java/io/micronaut/configuration/metrics/common/tags/CommonTagsConfigurer.java`) is active only when `micronaut.metrics.tags` or `micronaut.metrics.common-tags` is configured (`CommonTagsCondition`). It merges both maps (sorted, `common-tags` wins on key collisions because it is applied second), and applies them via `meterRegistry.config().commonTags(...)`. Its type is `MeterRegistry`, so it matches the composite and every child registry, and it runs with `HIGHEST_PRECEDENCE`.

## Export configuration

`ExportConfigurationProperties` (`@ConfigurationProperties("micronaut.metrics")`) exposes two `java.util.Properties` objects:

- `export` — bound with `@MapFormat(keyFormat = CAMEL_CASE, transformation = FLAT)`, so `micronaut.metrics.export.datadog.api-key` becomes the key `datadog.apiKey`. Registry factories pass `export::getProperty` straight to Micrometer config interfaces (see [Registries](registries.md)).
- `tags` — raw tag properties.

Key constants in `MeterRegistryFactory`: `micronaut.metrics.enabled`, `micronaut.metrics.binders`, `micronaut.metrics.tags`, `micronaut.metrics.common-tags`, `micronaut.metrics.export`. The full property list is on [Configuration](../configuration.md).

### Logging registry

`LoggingMeterRegistryFactory` creates a Micrometer `LoggingMeterRegistry` only when `micronaut.metrics.export.logging.enabled=true` (default `false`, set in the package-level `@Requires` of `micrometer/logging/package-info.java`). It lives in core rather than in its own module because it needs no extra dependency.

## Method annotations: @Timed and @Counted

Micrometer's `@Timed` and `@Counted` are plain annotations; the `micrometer-annotation` module's `TimedSetAnnotationMapper` and `CountedAnnotationMapper` add an `@InterceptorBinding(kind = AROUND)` at compile time. **The application must therefore put `micronaut-micrometer-annotation` on its annotation-processor path**; without it the interceptors never fire.

### TimedInterceptor

`TimedInterceptor` (`micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/intercept/TimedInterceptor.java`) is `@InterceptorBean(Timed.class)` with order `InterceptPhase.TRACE`. It reads the repeatable container `@TimedSet`, so a method can carry several `@Timed` annotations and gets one `Timer.Sample` per annotation.

| Return type | When the sample starts | When it stops |
|---|---|---|
| Synchronous | before `proceed()` | `finally` block; `exception` tag = thrown exception simple name or `none` |
| `CompletionStage` | before `proceed()` | `whenComplete` |
| Single-value `Publisher` (Mono-like) | on subscribe | `doOnSuccess` / `doOnError` |
| Multi-value `Publisher` | on first request | `doOnComplete` (error class remembered from `doOnError`) |

Timers are named from `@Timed.value` (default `TimedAspect.DEFAULT_METRIC_NAME`, i.e. Micrometer's `method.timed`), with `description`, `extraTags`, `percentiles` and `histogram` honoured, plus tags from method taggers and `exception`. Registration failures are logged, not thrown.

### CountedInterceptor

`CountedInterceptor` uses `@Counted.value` (default `method.counted`) and adds tags `exception` and `result` (`success` / `failure`). For synchronous methods, success is only counted when `recordFailuresOnly` is false; failures are always counted. In the reactive and `CompletionStage` branches the counter is incremented on completion regardless of `recordFailuresOnly` (`CountedInterceptor.java:80-104`).

### @MetricOptions

`@MetricOptions` (experimental, `micrometer-core/src/main/java/io/micronaut/configuration/metrics/annotation/MetricOptions.java`) refines both interceptors:

- `taggers` + `filterTaggers=true` restricts which `AbstractMethodTagger` beans contribute tags.
- `condition` is a Micronaut evaluated expression; `MetricOptionsUtil.evaluateCondition` evaluates it per invocation and the metric is skipped when it is false.

## The metrics management endpoint

`MetricsEndpoint` (`micrometer-core/src/main/java/io/micronaut/configuration/metrics/management/endpoint/MetricsEndpoint.java`) is `@Endpoint("metrics")`, non-sensitive by default, gated by `@RequiresMetrics`, and requires `micronaut-management` on the application classpath (it is `compileOnly` here).

| Operation | Path (default endpoint base) | Response |
|---|---|---|
| `listNames()` | `GET /metrics` | `{"names": [...]}` — sorted meter names from the primary registry |
| `getMetricDetails(name, tag)` | `GET /metrics/{name}?tag=key:value` | `name`, `description`, `baseUnit`, `measurements` (statistic/value, summed across matching meters except `MAX` which takes the maximum), `availableTags` (excluding tags already filtered on) |

A missing meter returns `null` (rendered as 404 by Micronaut management). A `tag` value not in `key:value` form raises `UnsatisfiedArgumentException`. The constructor takes `DataSource[]` purely to force data sources (and therefore their pool binders) to initialise before the endpoint is used.

The Prometheus scrape endpoint lives in the Prometheus registry module; see [Registries](registries.md#prometheus-and-the-prometheus-endpoint).
