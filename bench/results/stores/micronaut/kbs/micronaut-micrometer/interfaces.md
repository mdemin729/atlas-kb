---
title: Interfaces
summary: What micronaut-micrometer publishes (Maven artifacts, management endpoints, configuration namespaces) and what it consumes (Micrometer, Micronaut modules, monitoring backends).
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - micrometer-core/build.gradle.kts
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/management/endpoint/MetricsEndpoint.java
  - micrometer-registry-prometheus/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/management/PrometheusEndpoint.java
provides:
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-core"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-annotation"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-observation"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-observation-http"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-observation-datasource"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-bom"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-prometheus"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-datadog"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-cloudwatch"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-otlp"
  - kind: http-endpoint
    name: "GET /metrics"
    note: Management endpoint listing meter names
  - kind: http-endpoint
    name: "GET /metrics/{name}"
    note: Details for one meter, optional repeated tag=key:value query parameter
  - kind: http-endpoint
    name: "GET /prometheus"
    note: Prometheus scrape text from the prometheus registry module
consumes:
  - kind: package
    name: "io.micrometer:micrometer-core"
  - kind: package
    name: "io.micrometer:micrometer-observation"
  - kind: package
    name: "io.micrometer:micrometer-tracing"
  - kind: package
    name: "io.micronaut:micronaut-management"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "net.ttddyy.observation:datasource-micrometer"
  - kind: package
    name: "io.micrometer:micrometer-registry-prometheus"
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.micrometer:micronaut-micrometer-core` | Core integration library; group from `projectGroup`, artifact name from the README badge | `gradle.properties`, `README.md` |
| package | `io.micronaut.micrometer:micronaut-micrometer-annotation` | Annotation processor mappers for `@Counted`, `@TimedSet`, `@Observed` | `micrometer-annotation/src/main/java/io/micronaut/micrometer/annotation/processing/` |
| package | `io.micronaut.micrometer:micronaut-micrometer-observation` | Observation registry integration and `@Observed` interceptor | `settings.gradle` |
| package | `...:micronaut-micrometer-observation-http` | HTTP observation filters | `settings.gradle` |
| package | `...:micronaut-micrometer-observation-datasource` | DataSource observation proxy | `settings.gradle` |
| package | `...:micronaut-micrometer-bom` | BOM of all modules | `micrometer-bom/build.gradle` |
| package | `...:micronaut-micrometer-registry-<name>` | One per backend; the four listed in the front matter are examples, all 21 modules in `settings.gradle` follow the same naming (naming assumed from `useStandardizedProjectNames`) | `settings.gradle` |
| http-endpoint | `GET /metrics` | `MetricsEndpoint.listNames`, id `metrics`, not sensitive by default; path prefix depends on the application's `endpoints` configuration | `MetricsEndpoint.java:57` |
| http-endpoint | `GET /metrics/{name}` | `getMetricDetails`; `tag` values must be `key:value` | `MetricsEndpoint.java:115` |
| http-endpoint | `GET /prometheus` | `PrometheusEndpoint`, id `prometheus` | `PrometheusEndpoint.java:38` |
| other | `micronaut.metrics.*` config | `enabled`, `binders.<x>.enabled`, `export.<backend>.*`, `common-tags`/`tags` | `MeterRegistryFactory.java:46` |
| other | `micrometer.observation*` config | `micrometer.observations.common-key-value`, `micrometer.observation.http.*`, `micrometer.observation.datasource.*` | `ObservationProperties.java`, `AbstractObservationFilter.java`, `ObservationDataSourceConfig.java` |
| other | Extension beans | `MeterBinder`, `MeterFilter`, `MeterRegistryConfigurer`, `ServerRequestObservationConvention`, `ClientRequestObservationConvention` beans are picked up | `MeterRegistryFactory.java`, `ObservationServerFilter.java` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micrometer:micrometer-core` | Meter API; version `managed-micrometer` 1.17.1 | `gradle/libs.versions.toml` |
| package | `io.micrometer:micrometer-observation` | Observation API | `micrometer-observation/build.gradle` |
| package | `io.micrometer:micrometer-tracing` | `compileOnly` | `micrometer-observation/build.gradle` |
| package | `io.micrometer:micrometer-registry-<backend>` | One Micrometer registry per module, for example `micrometer-registry-prometheus` | `gradle/libs.versions.toml` |
| package | `io.micronaut:micronaut-management` | `@Endpoint` support, `compileOnly` | `micrometer-core/build.gradle.kts` |
| package | `io.micronaut.reactor:micronaut-reactor` | Reactor types | `micrometer-core/build.gradle.kts`, `micrometer-observation/build.gradle` |
| package | `net.ttddyy.observation:datasource-micrometer` | DataSource proxy observations | `gradle/libs.versions.toml` |
| package | `org.hdrhistogram:HdrHistogram` | Percentiles in `TimedInterceptor`, `compileOnly` | `micrometer-core/build.gradle.kts` |
| package | `io.prometheus:prometheus-metrics-exporter-pushgateway` | Pushgateway registry | `gradle/libs.versions.toml` |
| package | `com.newrelic.telemetry:micrometer-registry-new-relic` | New Relic telemetry registry | `gradle/libs.versions.toml` |
| other | Optional Micronaut and library integrations | `compileOnly`: micronaut-cache/JCache, grpc-api, logback, micronaut-jdbc, r2dbc-pool, micronaut-retry, Netty | `micrometer-core/build.gradle.kts` |
| service | Monitoring backends | Datadog, CloudWatch, Atlas, InfluxDB, StatsD, OTLP and others, reached by the Micrometer registries; endpoints and credentials come from `micronaut.metrics.export.<name>.*` (not enumerated here) | `micrometer-registry-*/src/main` |
