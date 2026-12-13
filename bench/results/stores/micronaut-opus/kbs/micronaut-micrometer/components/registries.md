---
title: Registry modules (micrometer-registry-*)
summary: The 21 backend registry modules - artifact, config prefix and wrapped Micrometer registry for each, plus the special cases (Prometheus endpoint, Pushgateway, CloudWatch, Stackdriver, StatsD native image, New Relic, Graphite).
order: 50
sources:
  - settings.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-registry.gradle
  - gradle/libs.versions.toml
  - micrometer-registry-prometheus/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/PrometheusMeterRegistryFactory.java
  - micrometer-registry-prometheus/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/management/PrometheusEndpoint.java
  - micrometer-registry-prometheus-pushgateway/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/pushgateway/PrometheusPushGatewayFactory.java
  - micrometer-registry-prometheus-pushgateway/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/pushgateway/PrometheusPushGatewayConfig.java
  - micrometer-registry-prometheus-pushgateway/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/pushgateway/PrometheusPushGatewayScheduler.java
  - micrometer-registry-cloudwatch/src/main/java/io/micronaut/configuration/metrics/micrometer/cloudwatch/CloudWatchMeterRegistryFactory.java
  - micrometer-registry-stackdriver/src/main/java/io/micronaut/configuration/metrics/micrometer/stackdriver/StackdriverMeterRegistryFactory.java
  - micrometer-registry-statsd/src/main/java/io/micronaut/configuration/metrics/micrometer/statsd/StatsdMeterRegistryFactory.java
  - micrometer-registry-statsd/src/main/java/io/micronaut/configuration/metrics/micrometer/statsd/NativeImageStatsdCondition.java
  - micrometer-registry-new-relic-telemetry/src/main/java/io/micronaut/configuration/metrics/micrometer/newrelictelemetry/NewRelicTelemetryMeterRegistryFactory.java
  - micrometer-registry-graphite/src/main/java/io/micronaut/configuration/metrics/micrometer/graphite/GraphiteMeterRegistryFactory.java
  - micrometer-registry-datadog/src/main/java/io/micronaut/configuration/metrics/micrometer/datadog/DatadogMeterRegistryFactory.java
---

# Registry modules (micrometer-registry-*)

Each `micrometer-registry-<backend>` module adds exactly one Micrometer `MeterRegistry` bean to the application. The convention plugin `buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-registry.gradle` gives every module an `api` dependency on `micrometer-core` (this repo) and `io.micrometer:micrometer-core`, and `compileOnly` on `micronaut-management`. The `MeterRegistryFactory` in core then adds the registry to the primary `CompositeMeterRegistry` (see [Core](core.md)).

## The common pattern

A typical factory is ~20 lines (`micrometer-registry-datadog/src/main/java/io/micronaut/configuration/metrics/micrometer/datadog/DatadogMeterRegistryFactory.java`):

1. `package-info.java` declares `@Requires(property = "micronaut.metrics.export.<backend>.enabled", notEquals = "false")` for the whole package, so the module is **on by default once it is on the classpath**.
2. A `@Factory` with a `@Singleton` method takes `ExportConfigurationProperties`, reads its flat `export` `Properties`, and passes `exportConfig::getProperty` as the Micrometer `*Config` (a functional interface whose `get(key)` is called with keys like `datadog.apiKey`, `datadog.step`).
3. The registry is constructed with `Clock.SYSTEM`.

Because config is passed through as raw properties, every option documented by the Micrometer registry's `*Config` interface is available under `micronaut.metrics.export.<prefix>.<kebab-case-option>` without code in this repository.

## Module inventory

Artifact IDs follow `io.micronaut.micrometer:micronaut-micrometer-<directory>` (standardized project names, `settings.gradle`).

| Module directory | Config prefix (`micronaut.metrics.export.` + …) | Registry class | Upstream dependency |
|---|---|---|---|
| `micrometer-registry-appoptics` | `appoptics` | `AppOpticsMeterRegistry` | `io.micrometer:micrometer-registry-appoptics` |
| `micrometer-registry-atlas` | `atlas` | `AtlasMeterRegistry` | `io.micrometer:micrometer-registry-atlas` (Jackson 2 pinned via constraints) |
| `micrometer-registry-azure-monitor` | `azuremonitor` | `AzureMonitorMeterRegistry` | `io.micrometer:micrometer-registry-azure-monitor` |
| `micrometer-registry-cloudwatch` | `cloudwatch` | `CloudWatchMeterRegistry` (cloudwatch2) | `io.micrometer:micrometer-registry-cloudwatch2`, `io.micronaut.aws:micronaut-aws-sdk-v2`, `io.micronaut.aws:micronaut-aws-ua` |
| `micrometer-registry-datadog` | `datadog` | `DatadogMeterRegistry` | `io.micrometer:micrometer-registry-datadog` |
| `micrometer-registry-dynatrace` | `dynatrace` | `DynatraceMeterRegistry` | `io.micrometer:micrometer-registry-dynatrace` |
| `micrometer-registry-elastic` | `elastic` | `ElasticMeterRegistry` | `io.micrometer:micrometer-registry-elastic` |
| `micrometer-registry-ganglia` | `ganglia` | `GangliaMeterRegistry` | `io.micrometer:micrometer-registry-ganglia` |
| `micrometer-registry-graphite` | `graphite` | `GraphiteMeterRegistry` | `io.micrometer:micrometer-registry-graphite` |
| `micrometer-registry-humio` | `humio` | `HumioMeterRegistry` | `io.micrometer:micrometer-registry-humio` |
| `micrometer-registry-influx` | `influx` | `InfluxMeterRegistry` | `io.micrometer:micrometer-registry-influx` |
| `micrometer-registry-jmx` | `jmx` | `JmxMeterRegistry` | `io.micrometer:micrometer-registry-jmx` |
| `micrometer-registry-kairos` | `kairos` | `KairosMeterRegistry` | `io.micrometer:micrometer-registry-kairos` |
| `micrometer-registry-new-relic` | `newrelic` | `NewRelicMeterRegistry` | `io.micrometer:micrometer-registry-new-relic` |
| `micrometer-registry-new-relic-telemetry` | `newrelic` | `com.newrelic.telemetry.micrometer.NewRelicRegistry` | `com.newrelic.telemetry:micrometer-registry-new-relic` |
| `micrometer-registry-otlp` | `otlp` | `OtlpMeterRegistry` | `io.micrometer:micrometer-registry-otlp` (+ `protobuf-java` pinned) |
| `micrometer-registry-prometheus` | `prometheus` | `io.micrometer.prometheusmetrics.PrometheusMeterRegistry` | `io.micrometer:micrometer-registry-prometheus` |
| `micrometer-registry-prometheus-pushgateway` | `prometheus.pushgateway` | (uses the Prometheus registry) | `io.prometheus:prometheus-metrics-exporter-pushgateway` |
| `micrometer-registry-signalfx` | `signalfx` | `SignalFxMeterRegistry` | `io.micrometer:micrometer-registry-signalfx` |
| `micrometer-registry-stackdriver` | `stackdriver` | `StackdriverMeterRegistry` | `io.micrometer:micrometer-registry-stackdriver` (+ `protobuf-java` pinned) |
| `micrometer-registry-statsd` | `statsd` | `StatsdMeterRegistry` | `io.micrometer:micrometer-registry-statsd` |

Both New Relic modules use the same `newrelic` prefix and enable flag, so they are not meant to be on the classpath together. The logging registry (`micronaut.metrics.export.logging`, off by default) lives in core. The user guide still contains a Wavefront page (`src/main/docs/guide/metricsAndReporters/metricsAndReportersWavefront.adoc`), but the module was removed ("Wavefront is end-of-life", `micrometer-bom/build.gradle`). Oracle Cloud monitoring is documented here but implemented in the separate micronaut-oracle-cloud project.

## Special cases

### Prometheus and the prometheus endpoint

`PrometheusMeterRegistryFactory` builds the registry (no clock argument). The module also ships `PrometheusEndpoint` (`micrometer-registry-prometheus/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/management/PrometheusEndpoint.java`), a Micronaut management `@Endpoint("prometheus")`:

- `scrapeStream()` is the `@Read` operation, producing `text/plain; version=0.0.4`, annotated `@ExecuteOn(TaskExecutors.BLOCKING)` so large scrapes do not block the event loop.
- It writes the scrape into an in-memory `ByteArrayOutputStream` subclass and returns an `InputStream` over the same buffer without copying. The next buffer is pre-sized at previous size + 12.5% (min 8 KiB) via `initialBufferSize`.
- The older `String scrape()` and the two-argument constructor taking an `ExecutorService` are deprecated (since 6.0 and 6.1.1 respectively).

Endpoint sensitivity and path follow Micronaut management defaults (`endpoints.prometheus.*`); the endpoint does not override `defaultSensitive`, so its sensitivity is whatever micronaut-management defaults to (not determined from this repository).

### Prometheus Pushgateway

`micrometer-registry-prometheus-pushgateway` depends on the Prometheus module and adds:

- `PrometheusPushGatewayConfig` — `@ConfigurationProperties("micronaut.metrics.export.prometheus.pushgateway")` with a `@ConfigurationBuilder` over `io.prometheus.metrics.exporter.pushgateway.PushGateway.Builder` (so builder options like `address`, `job`, `scheme` are configurable), plus `basic-auth-username`, `basic-auth-password`, `grouping-keys`, `interval`, `initial-delay`.
- `PrometheusPushGatewayFactory` — builds a `PushGateway` bound to the Prometheus registry's `PrometheusRegistry`, applying basic auth only if both username and password are set.
- `PrometheusPushGatewayScheduler` — `@Scheduled(fixedDelay = "${micronaut.metrics.export.prometheus.pushgateway.interval:1m}", initialDelay = "${...initial-delay:1m}")` calls `pushGateway.push()`.

### CloudWatch

`CloudWatchMeterRegistryFactory` extends micronaut-aws's `AwsClientFactory`, creating `CloudWatchClient` / `CloudWatchAsyncClient` beans (credentials and region come from micronaut-aws provider chains; optional `AWSServiceConfiguration` named `CloudWatchClient.SERVICE_NAME`). The registry uses the async client, which requires an `SdkAsyncHttpClient` bean. If `cloudwatch.namespace` is not configured it defaults to `micronaut`.

### Stackdriver

`StackdriverMeterRegistryFactory` wraps the export properties in a `StackdriverConfig` whose `projectId()` falls back, lazily and once, through: system property/env `GOOGLE_CLOUD_PROJECT`, then `GCLOUD_PROJECT`, App Engine `com.google.appengine.application.id`, `project_id` from the JSON at `GOOGLE_APPLICATION_CREDENTIALS`, the gcloud CLI config (`CLOUDSDK_CONFIG`, `%APPDATA%/gcloud` or `~/.config/gcloud`), and finally the GCE metadata server `http://metadata.google.internal/computeMetadata/v1/project/project-id` (1 s timeouts, requires `Metadata-Flavor: Google`).

### StatsD under GraalVM native image

`StatsdMeterRegistryFactory` registers a `NativeImageUdpStatsdLineSink` only when `NativeImageStatsdCondition` matches: system property `org.graalvm.nativeimage.imagecode=runtime` and `micronaut.metrics.export.statsd.protocol` is UDP (default). The registry then uses that line sink instead of Micrometer's default Netty-based sender. The factory also carries `@TypeHint`s for Micrometer's shaded Netty classes and a `native-image.properties` resource.

### New Relic Telemetry

`NewRelicTelemetryMeterRegistryFactory` builds a `NewRelicRegistry` with common attribute `host` = local hostname, adds meter filters `ignoreTags("plz_ignore_me")` and `denyNameStartsWith("jvm.threads")`, and starts it on a thread named `newrelic.micrometer.registry`. The `jvm.threads` deny filter means JVM thread metrics never reach New Relic through this module.

### Graphite

`GraphiteMeterRegistryFactory` exposes a `GraphiteConfig` bean whose `tagsAsPrefix()` is read from the list property `micronaut.metrics.export.graphite.tags-as-prefix` rather than from the flat properties (which cannot express arrays).

### Registries depending on the composite

The OTLP, StatsD and Stackdriver factory methods additionally declare `@Requires(beans = CompositeMeterRegistry.class)` and `micronaut.metrics.enabled != false`.
