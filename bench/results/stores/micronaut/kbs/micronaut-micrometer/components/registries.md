---
title: Registry modules
summary: The 24 micrometer-registry-* modules, each a small factory turning micronaut.metrics.export.<name> properties into a Micrometer MeterRegistry, plus the Prometheus endpoint.
order: 30
sources:
  - settings.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-registry.gradle
  - micrometer-registry-prometheus/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/PrometheusMeterRegistryFactory.java
  - micrometer-registry-prometheus/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/management/PrometheusEndpoint.java
---

# Registry modules

Each `micrometer-registry-<name>` module adds one monitoring backend. Pattern (from `PrometheusMeterRegistryFactory`):

1. A `@Factory` class in `io.micronaut.configuration.metrics.micrometer.<name>` with constants `<NAME>_CONFIG = "micronaut.metrics.export.<name>"` and `<NAME>_ENABLED = <NAME>_CONFIG + ".enabled"`.
2. A `package-info.java` with `@Requires(property = <NAME>_ENABLED, notEquals = "false")`, so the registry is on once the module is on the classpath, unless disabled.
3. A `@Singleton` method taking `ExportConfigurationProperties` and building the Micrometer registry from `getExport()` properties.

`MeterRegistryFactory` in core then collects all such registries into the composite registry (see [Core](core.md)).

## Modules

`appoptics`, `atlas`, `azure-monitor`, `cloudwatch`, `datadog`, `dynatrace`, `elastic`, `ganglia`, `graphite`, `humio`, `influx`, `jmx`, `kairos`, `new-relic`, `new-relic-telemetry`, `otlp`, `prometheus`, `prometheus-pushgateway`, `signalfx`, `stackdriver`, `statsd`. (`settings.gradle` lists these plus others; Wavefront was removed as end-of-life per `micrometer-bom/build.gradle`.) Logging output lives in core, not in a registry module.

Each module's `api` dependencies are `micrometer-core` (Micrometer) and this repo's core module; the Micrometer backend artifact comes from the version catalog (for example `io.micrometer:micrometer-registry-prometheus`). Third-party libraries pinned in `gradle/libs.versions.toml` include `io.prometheus:prometheus-metrics-exporter-pushgateway` and `com.newrelic.telemetry:micrometer-registry-new-relic`.

Some modules have extra logic: `CloudWatchMeterRegistryFactory` uses default namespace `micronaut`; `StatsdMeterRegistryFactory` and `StackdriverMeterRegistryFactory` have larger factories (AppEngine id lookup in Stackdriver).

## Prometheus endpoint

`PrometheusEndpoint` (`@Endpoint("prometheus")`) returns the scrape text from `PrometheusMeterRegistry`. Since 6.1.1 the scrape is written to an in-memory buffer sized from the previous scrape (`lastScrapeSize`), and the endpoint runs on the `BLOCKING` executor; the constructor taking an `ExecutorService` and the `String scrape()` method are deprecated.

`prometheus-pushgateway` pushes instead of being scraped (`PrometheusPushGatewayFactory`, enabled by `PROMETHEUS_PUSHGATEWAY_ENABLED`).
