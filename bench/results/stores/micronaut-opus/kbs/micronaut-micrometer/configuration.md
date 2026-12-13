---
title: Configuration reference
summary: Every configuration property read by the code - micronaut.metrics.* (global, export, binders, web, tags) and micrometer.observation.* - with defaults and the class that reads it.
order: 80
sources:
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/MeterRegistryFactory.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/micrometer/ExportConfigurationProperties.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/config/HttpMetricsConfig.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/config/HttpMeterConfig.java
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/netty/ByteBufAllocatorMetricsConfig.java
  - micrometer-observation/src/main/java/io/micronaut/micrometer/observation/ObservationProperties.java
  - micrometer-observation-http/src/main/java/io/micronaut/micrometer/observation/http/ObservationHttpExclusionsConfiguration.java
  - micrometer-observation-datasource/src/main/java/io/micronaut/micrometer/observation/datasource/ObservationDataSourceConfig.java
  - micrometer-registry-prometheus-pushgateway/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/pushgateway/PrometheusPushGatewayConfig.java
---

# Configuration reference

Configuration is read through Micronaut's environment (`application.yml`, properties, environment variables, etc.). Property names below are in Micronaut's kebab-case form. "on" means the feature is active unless the property is set to `false`.

## Global (micrometer-core)

| Property | Default | Read by | Effect |
|---|---|---|---|
| `micronaut.metrics.enabled` | on | `@RequiresMetrics`, `micrometer/package-info.java` | Master switch for all metrics beans |
| `micronaut.metrics.tags.*` | — | `CommonTagsConfigurer` | Common tags applied to every registry |
| `micronaut.metrics.common-tags.*` | — | `CommonTagsConfigurer` | Same as above; wins on duplicate keys |
| `micronaut.metrics.export.*` | — | `ExportConfigurationProperties` | Flattened to camelCase keys and passed to Micrometer registry configs |
| `micronaut.metrics.export.logging.enabled` | **off** | `LoggingMeterRegistryFactory` | Adds a `LoggingMeterRegistry` |

## Registry export

For each backend module, `micronaut.metrics.export.<prefix>.enabled` (default on) toggles the registry and every other key under the prefix is handed to the Micrometer `*Config`. Prefixes: `appoptics`, `atlas`, `azuremonitor`, `cloudwatch`, `datadog`, `dynatrace`, `elastic`, `ganglia`, `graphite`, `humio`, `influx`, `jmx`, `kairos`, `newrelic`, `otlp`, `prometheus`, `signalfx`, `stackdriver`, `statsd`. See [Registries](components/registries.md).

Module-specific extras:

| Property | Default | Notes |
|---|---|---|
| `micronaut.metrics.export.cloudwatch.namespace` | `micronaut` | Defaulted in `CloudWatchMeterRegistryFactory` |
| `micronaut.metrics.export.graphite.tags-as-prefix` | empty | List; bound separately from the flat properties |
| `micronaut.metrics.export.stackdriver.project-id` | auto-detected | Fallback chain described in [Registries](components/registries.md#stackdriver) |
| `micronaut.metrics.export.statsd.protocol` | UDP | Determines whether the native-image UDP line sink is used |
| `micronaut.metrics.export.prometheus.pushgateway.enabled` | on | Requires Prometheus enabled too |
| `micronaut.metrics.export.prometheus.pushgateway.interval` | `1m` | Push period |
| `micronaut.metrics.export.prometheus.pushgateway.initial-delay` | `1m` | First push delay |
| `micronaut.metrics.export.prometheus.pushgateway.basic-auth-username` / `basic-auth-password` | — | Both required to enable basic auth (credentials: supply via secrets, not committed config) |
| `micronaut.metrics.export.prometheus.pushgateway.grouping-keys.*` | — | Pushgateway grouping key map |
| `micronaut.metrics.export.prometheus.pushgateway.<builder option>` | — | Any `PushGateway.Builder` setter except `basicAuth` and `groupingKey` |

Credentials for SaaS backends (API keys, tokens) are ordinary keys under the backend prefix, e.g. `micronaut.metrics.export.datadog.api-key`; their names are defined by Micrometer, not by this repository.

## Binders (`micronaut.metrics.binders.*`)

| Property | Default |
|---|---|
| `jvm.enabled`, `uptime.enabled`, `processor.enabled`, `files.enabled`, `logback.enabled` | on |
| `executor.enabled` | on (also controls Netty event loop gauges) |
| `jdbc.enabled`, `r2dbc.enabled`, `cache.enabled` | on |
| `grpc.enabled`, `grpc.server.enabled`, `grpc.client.enabled` | on |
| `retry.enabled` | **off** |
| `netty.channels.enabled`, `netty.queues.enabled`, `netty.bytebuf-allocators.enabled` | **off** |
| `netty.bytebuf-allocators.metrics` | all `ByteBufAllocatorMetricKind` values (`POOLED_ALLOCATOR`, `UNPOOLED_ALLOCATOR`, `POOLED_ARENAS`, `POOLED_ARENAS_SUBPAGES`, `POOLED_ARENAS_CHUNKLISTS`, `POOLED_ARENAS_CHUNKS`); an empty set also means all |
| `web.enabled` | on |
| `web.client-errors-uris.enabled` | `true`; when `false`, 4xx `uri` tags collapse to `UNAUTHORIZED` / `BAD_REQUEST` |
| `web.server.percentiles`, `.histogram`, `.min`, `.max`, `.slos` | unset; configuring `web.server` creates a `MeterFilter` for `http.server.requests` (times in seconds) |
| `web.client.percentiles`, `.histogram`, `.min`, `.max`, `.slos` | same for `http.client.requests` |

Filter paths:

| Property | Default |
|---|---|
| `micronaut.metrics.http.path` | `/**` (server metrics filter pattern) |
| `micronaut.metrics.http.client.path` | `/**` (client metrics filter pattern) |

## Observation (`micrometer.observation*`)

| Property | Default | Read by |
|---|---|---|
| `micrometer.observations.common-key-value.*` | — | `ObservationProperties` → `commonKeyValuesFilter` (note the plural `observations`) |
| `micrometer.observation.http.server.enabled` | `true` | `ObservationServerFilter`; also consulted by core's `WebMetricsServerCondition` |
| `micrometer.observation.http.client.enabled` | `true` | `ObservationClientFilter`; also consulted by `WebMetricsClientCondition` |
| `micrometer.observation.http.server.path` | `/**` | Server observation filter pattern |
| `micrometer.observation.http.client.path` | `/**` | Client observation filter pattern |
| `micrometer.observation.http.exclusions` | — | List of regexes; matching paths are not observed |
| `micrometer.observation.datasource.enabled` | **`false`** | `ObservationDataSourceConfig` |
| `micrometer.observation.datasource.proxy-result-set` | `true` | Proxy `ResultSet`s |
| `micrometer.observation.datasource.proxy-generated-keys` | `true` | Proxy generated-key result sets |
| `micrometer.observation.datasource.listener.*` | — | Setters of `DataSourceObservationListener` |

## Management endpoints

The `metrics` and `prometheus` endpoints are configured with the standard Micronaut management keys (`endpoints.metrics.*`, `endpoints.prometheus.*`, e.g. `enabled`, `sensitive`). `MetricsEndpoint` sets `defaultSensitive = false`.
