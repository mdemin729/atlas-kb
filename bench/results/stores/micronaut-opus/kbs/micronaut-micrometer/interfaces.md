---
title: Interfaces
summary: Everything crossing the repository boundary - published io.micronaut.micrometer Maven artifacts, the /metrics and /prometheus endpoints, metric names, SPIs, and the libraries, backends and configuration consumed.
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - micrometer-core/build.gradle.kts
  - micrometer-observation/build.gradle
  - micrometer-observation-http/build.gradle
  - micrometer-observation-datasource/build.gradle
  - micrometer-annotation/build.gradle
  - micrometer-registry-cloudwatch/build.gradle.kts
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micrometer-registry.gradle
  - micrometer-core/src/main/java/io/micronaut/configuration/metrics/management/endpoint/MetricsEndpoint.java
  - micrometer-registry-prometheus/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/management/PrometheusEndpoint.java
  - micrometer-registry-prometheus-pushgateway/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/pushgateway/PrometheusPushGatewayScheduler.java
  - micrometer-registry-stackdriver/src/main/java/io/micronaut/configuration/metrics/micrometer/stackdriver/StackdriverMeterRegistryFactory.java
provides:
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-bom"
    note: BOM managing all modules and Micrometer versions
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-core"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-annotation"
    note: Annotation processor making @Timed, @Counted, @Observed interceptable
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-observation"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-observation-http"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-observation-datasource"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-appoptics"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-atlas"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-azure-monitor"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-cloudwatch"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-datadog"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-dynatrace"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-elastic"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-ganglia"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-graphite"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-humio"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-influx"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-jmx"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-kairos"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-new-relic"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-new-relic-telemetry"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-otlp"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-prometheus"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-prometheus-pushgateway"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-signalfx"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-stackdriver"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-registry-statsd"
  - kind: http-endpoint
    name: "GET /metrics"
    note: Management endpoint listing meter names (in the host application)
  - kind: http-endpoint
    name: "GET /metrics/{name}"
    note: Meter details; optional tag=key:value query filters
  - kind: http-endpoint
    name: "GET /prometheus"
    note: Prometheus text exposition, from micronaut-micrometer-registry-prometheus
  - kind: other
    name: "http.server.requests"
    note: Timer/observation for inbound HTTP requests
  - kind: other
    name: "http.client.requests"
    note: Timer/observation for outbound HTTP client requests
consumes:
  - kind: package
    name: "io.micrometer:micrometer-core"
  - kind: package
    name: "io.micrometer:micrometer-observation"
  - kind: package
    name: "io.micrometer:micrometer-tracing"
    note: Optional, compileOnly; activates tracing handlers
  - kind: package
    name: "io.micrometer:micrometer-registry-appoptics"
  - kind: package
    name: "io.micrometer:micrometer-registry-atlas"
  - kind: package
    name: "io.micrometer:micrometer-registry-azure-monitor"
  - kind: package
    name: "io.micrometer:micrometer-registry-cloudwatch2"
  - kind: package
    name: "io.micrometer:micrometer-registry-datadog"
  - kind: package
    name: "io.micrometer:micrometer-registry-dynatrace"
  - kind: package
    name: "io.micrometer:micrometer-registry-elastic"
  - kind: package
    name: "io.micrometer:micrometer-registry-ganglia"
  - kind: package
    name: "io.micrometer:micrometer-registry-graphite"
  - kind: package
    name: "io.micrometer:micrometer-registry-humio"
  - kind: package
    name: "io.micrometer:micrometer-registry-influx"
  - kind: package
    name: "io.micrometer:micrometer-registry-jmx"
  - kind: package
    name: "io.micrometer:micrometer-registry-kairos"
  - kind: package
    name: "io.micrometer:micrometer-registry-new-relic"
  - kind: package
    name: "io.micrometer:micrometer-registry-otlp"
  - kind: package
    name: "io.micrometer:micrometer-registry-prometheus"
  - kind: package
    name: "io.micrometer:micrometer-registry-signalfx"
  - kind: package
    name: "io.micrometer:micrometer-registry-stackdriver"
  - kind: package
    name: "io.micrometer:micrometer-registry-statsd"
  - kind: package
    name: "com.newrelic.telemetry:micrometer-registry-new-relic"
  - kind: package
    name: "io.prometheus:prometheus-metrics-exporter-pushgateway"
  - kind: package
    name: "net.ttddyy.observation:datasource-micrometer"
  - kind: package
    name: "io.micronaut:micronaut-aop"
  - kind: package
    name: "io.micronaut:micronaut-core-reactive"
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: Optional; needed for the metrics and prometheus endpoints
  - kind: package
    name: "io.micronaut:micronaut-http-server-netty"
    note: Optional; HTTP filters and Netty binders
  - kind: package
    name: "io.micronaut:micronaut-retry"
    note: Optional; retry metrics
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-sdk-v2"
  - kind: package
    name: "io.micronaut.aws:micronaut-aws-ua"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc"
    note: Optional; JDBC pool metrics
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-hikari"
    note: Optional; Hikari observation filter
  - kind: package
    name: "io.micronaut.cache:micronaut-cache-core"
    note: Optional
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "io.grpc:grpc-api"
    note: Optional; gRPC metrics interceptors
  - kind: package
    name: "io.r2dbc:r2dbc-pool"
    note: Optional; R2DBC pool metrics
  - kind: package
    name: "ch.qos.logback:logback-classic"
    note: Optional; logback.events metrics
  - kind: package
    name: "org.hdrhistogram:HdrHistogram"
    note: Optional
  - kind: package
    name: "com.google.protobuf:protobuf-java"
  - kind: service
    name: "metadata.google.internal"
    note: GCE metadata server queried for the Stackdriver project id fallback
---

# Interfaces

micronaut-micrometer is a library: its "provided" interfaces are Maven artifacts plus the HTTP endpoints, metric names and extension points they add **to the host Micronaut application**. Its "consumed" interfaces are libraries and, indirectly through Micrometer, monitoring backends.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.micrometer:micronaut-micrometer-bom` | Platform BOM | `micrometer-bom/build.gradle`, `gradle.properties` (`projectGroup`) |
| package | `io.micronaut.micrometer:micronaut-micrometer-core` | Composite registry, binders, `@Timed`/`@Counted` interceptors, `metrics` endpoint | `settings.gradle`, `micrometer-core/build.gradle.kts` |
| package | `io.micronaut.micrometer:micronaut-micrometer-annotation` | Compile-time `AnnotationMapper`s; must be on the annotation-processor path | `micrometer-annotation/src/main/resources/META-INF/services/io.micronaut.inject.annotation.AnnotationMapper` |
| package | `io.micronaut.micrometer:micronaut-micrometer-observation` | `ObservationRegistry`, `@Observed` interceptor | `micrometer-observation/build.gradle` |
| package | `io.micronaut.micrometer:micronaut-micrometer-observation-http` | HTTP server/client observation filters | `micrometer-observation-http/build.gradle` |
| package | `io.micronaut.micrometer:micronaut-micrometer-observation-datasource` | JDBC observation via datasource-proxy | `micrometer-observation-datasource/build.gradle` |
| package | `io.micronaut.micrometer:micronaut-micrometer-registry-{appoptics, atlas, azure-monitor, cloudwatch, datadog, dynatrace, elastic, ganglia, graphite, humio, influx, jmx, kairos, new-relic, new-relic-telemetry, otlp, prometheus, prometheus-pushgateway, signalfx, stackdriver, statsd}` | One artifact per backend (21) | `settings.gradle` |
| http-endpoint | `GET /metrics` | Micronaut management endpoint id `metrics`, returns `{"names":[...]}`; default non-sensitive | `micrometer-core/src/main/java/io/micronaut/configuration/metrics/management/endpoint/MetricsEndpoint.java:57` |
| http-endpoint | `GET /metrics/{name}` | Meter details; repeated `tag=key:value` query params filter | `MetricsEndpoint.java:115` |
| http-endpoint | `GET /prometheus` | Endpoint id `prometheus`, `text/plain; version=0.0.4`, runs on blocking executor | `micrometer-registry-prometheus/src/main/java/io/micronaut/configuration/metrics/micrometer/prometheus/management/PrometheusEndpoint.java:38` |
| other (metric) | `http.server.requests` | Timer with `method`, `status`, `uri`, `exception` tags (core filter) or observation with same name (observation-http) | `micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/web/config/HttpServerMeterConfig.java:36`, `DefaultServerRequestObservationConvention.java:36` |
| other (metric) | `http.client.requests` | Adds `serviceId` tag in core filter | `HttpClientMeterConfig.java:36`, `DefaultClientRequestObservationConvention.java:33` |
| other (metric) | `jdbc.connections.active` / `max` / `min` / `usage` | Gauges tagged `name` | `micrometer-core/src/main/java/io/micronaut/configuration/metrics/binder/datasource/DataSourcePoolMetricsBinder.java:97` |
| other (metric) | `method.counted`, `method.timed`, `method.observed` | Default names for annotation-driven meters/observations | `CountedInterceptor.java:57`, `TimedInterceptor.java:76`, `ObservedInterceptor.java:64` |
| other (metric) | `micronaut.retry.attempt.total`, `executor`, `logback.events`, `netty.*` | See [Binders](components/binders.md) | `binder/*` |
| scheduled job | `PrometheusPushGatewayScheduler.pushData` | Pushes to Pushgateway every `interval` (default `1m`) | `micrometer-registry-prometheus-pushgateway/.../PrometheusPushGatewayScheduler.java:40` |
| public API (SPI) | `MeterRegistryConfigurer<T>` | Customise registries | `micrometer-core/.../aggregator/MeterRegistryConfigurer.java` |
| public API (SPI) | `AbstractMethodTagger` | Add tags to `@Timed`/`@Counted` | `micrometer-core/.../aggregator/AbstractMethodTagger.java` |
| public API | `@RequiresMetrics`, `@MetricOptions` | Conditional bean annotation; per-method metric options | `micrometer-core/.../annotation/` |
| public API (SPI) | `ServerRequestObservationConvention`, `ClientRequestObservationConvention` | Override HTTP observation naming / key values | `micrometer-observation-http/.../instrumentation/` |
| public API | `ObservedReactorPropagation.currentObservation` | Read observation from Reactor context (experimental) | `micrometer-observation/.../utils/ObservedReactorPropagation.java` |

Endpoint paths assume Micronaut management's default base path; the host application can change it via `endpoints.*` configuration.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micrometer:micrometer-core` | api of every module (1.17.1) | `buildSrc/.../io.micronaut.build.internal.micrometer-module.gradle` |
| package | `io.micrometer:micrometer-observation` | Observation modules | `micrometer-observation/build.gradle` |
| package | `io.micrometer:micrometer-tracing` | compileOnly, optional (1.7.1) | `micrometer-observation/build.gradle` |
| package | `io.micrometer:micrometer-registry-*` | appoptics, atlas, azure-monitor, cloudwatch2, datadog, dynatrace, elastic, ganglia, graphite, humio, influx, jmx, kairos, new-relic, otlp, prometheus, signalfx, stackdriver, statsd | `gradle/libs.versions.toml:69-87` |
| package | `com.newrelic.telemetry:micrometer-registry-new-relic` | New Relic Telemetry module (0.10.0) | `gradle/libs.versions.toml:61` |
| package | `io.prometheus:prometheus-metrics-exporter-pushgateway` | Pushgateway module (1.9.0) | `gradle/libs.versions.toml:58` |
| package | `net.ttddyy.observation:datasource-micrometer` | JDBC observation (2.3.0) | `micrometer-observation-datasource/build.gradle` |
| package | `io.micronaut:micronaut-aop`, `micronaut-core-reactive` | Interceptors, reactive support | `micrometer-annotation/build.gradle`, `micrometer-observation/build.gradle` |
| package | `io.micronaut:micronaut-management`, `micronaut-http-server-netty`, `micronaut-retry` | compileOnly integrations | `micrometer-core/build.gradle.kts` |
| package | `io.micronaut.aws:micronaut-aws-sdk-v2`, `micronaut-aws-ua` | CloudWatch client factory | `micrometer-registry-cloudwatch/build.gradle.kts` |
| package | `io.micronaut.sql:micronaut-jdbc`, `micronaut-jdbc-hikari` | compileOnly | `micrometer-core/build.gradle.kts`, `micrometer-observation-datasource/build.gradle` |
| package | `io.micronaut.cache:micronaut-cache-core`, JCache API | compileOnly | `micrometer-core/build.gradle.kts` |
| package | `io.projectreactor:reactor-core` | Interceptors and publishers | `micrometer-core/build.gradle.kts` (`mn.reactor`) |
| package | `io.grpc:grpc-api`, `io.r2dbc:r2dbc-pool`, `ch.qos.logback:logback-classic`, `org.hdrhistogram:HdrHistogram`, Netty buffer/epoll/kqueue | compileOnly integrations | `micrometer-core/build.gradle.kts` |
| package | `com.google.protobuf:protobuf-java` | Pinned for OTLP and Stackdriver to avoid a vulnerable transitive version | `micrometer-registry-otlp/build.gradle`, `micrometer-registry-stackdriver/build.gradle` |
| service | Monitoring backends (Datadog, Dynatrace, Elastic, InfluxDB, New Relic, OTLP collector, StatsD agent, Graphite, Ganglia, KairosDB, Humio, SignalFx, AppOptics, Atlas, Azure Monitor, JMX) | Reached by the Micrometer registry, URLs/hosts from `micronaut.metrics.export.<backend>.*` or Micrometer defaults; not addressed in this repo's code | [Registries](components/registries.md) |
| service | Amazon CloudWatch | Via `CloudWatchAsyncClient` from micronaut-aws | `CloudWatchMeterRegistryFactory.java:108` |
| service | Google Cloud Monitoring (Stackdriver) | Via Micrometer Stackdriver registry | `StackdriverMeterRegistryFactory.java:95` |
| service | `metadata.google.internal` | `GET http://metadata.google.internal/computeMetadata/v1/project/project-id` as last project-id fallback | `StackdriverMeterRegistryFactory.java:305` |
| service | Prometheus Pushgateway | Address from `micronaut.metrics.export.prometheus.pushgateway.*` builder options | `PrometheusPushGatewayConfig.java` |
| bean (host app) | `io.micrometer.tracing.Tracer`, `Propagator` | Supplied by the application (e.g. micronaut-tracing) to enable tracing handlers | `DefaultObservedFactory.java:91-116` |
| bean (host app) | `DataSourcePoolMetadata`, `DataSource`, `ConnectionFactory`, `CacheManager`, `ExecutorService` | Instrumented when present | [Binders](components/binders.md) |
| configuration | `micronaut.metrics.*`, `micrometer.observation.*`, `micrometer.observations.*` | See [Configuration](configuration.md) | — |
| environment | `GOOGLE_CLOUD_PROJECT`, `GCLOUD_PROJECT`, `GOOGLE_APPLICATION_CREDENTIALS`, `CLOUDSDK_CONFIG`, `APPDATA` | Stackdriver project-id detection | `StackdriverMeterRegistryFactory.java:54-58` |
| secret (config names) | backend API keys under `micronaut.metrics.export.<backend>.*`; `micronaut.metrics.export.prometheus.pushgateway.basic-auth-password` | Names defined by Micrometer / `PrometheusPushGatewayConfig` | [Configuration](configuration.md) |
