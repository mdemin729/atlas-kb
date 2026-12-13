---
title: Configuration reference
summary: Every configuration prefix the modules read (micronaut.otel, otel.*, otel.instrumentation.*, otel.exporter.zipkin, tracing.*), with defaults and the enable/disable switches that gate each feature.
order: 70
sources:
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/conf/OpenTelemetryConfigurationProperties.java
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/DefaultOpenTelemetryFactory.java
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/instrument/util/OpenTelemetryExclusionsConfiguration.java
  - tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/AbstractOpenTelemetryFilter.java
  - tracing-opentelemetry-kafka/src/main/java/io/micronaut/tracing/opentelemetry/instrument/kafka/KafkaTelemetryConfiguration.java
  - tracing-jaeger/src/main/java/io/micronaut/tracing/jaeger/JaegerConfiguration.java
  - tracing-brave/src/main/java/io/micronaut/tracing/brave/BraveTracerConfiguration.java
---

# Configuration reference

Everything is configured through ordinary Micronaut configuration (`application.yml`, environment variables, system properties). The repository has no config files of its own beyond tests. A generated reference is also published with the guide: `micronaut-docs-asciidoc-config-props` runs as an annotation processor in `buildSrc/src/main/groovy/io.micronaut.build.internal.tracing-module.gradle`.

## Feature switches

| Property | Default | Gates | Evidence |
|---|---|---|---|
| `micronaut.otel.enabled` | `true` | Whole `io.micronaut.tracing.opentelemetry` package and the Logback appender installer | `tracing-opentelemetry/.../package-info.java:22` |
| `otel.instrumentation.jdbc.enabled` | enabled unless `false` | JDBC `DataSource` wrapping | `tracing-opentelemetry-jdbc/.../package-info.java:22` |
| `otel.instrumentation.r2dbc.enabled` | `true` | R2DBC `ConnectionFactory` replacement | `R2dbcTelemetryConfiguration.java:30` |
| `otel.instrumentation.ucp.enabled` | enabled unless `false` | Oracle UCP metrics | `tracing-opentelemetry-ucp/.../package-info.java:23` |
| `otel.instrumentation.kafka.enabled` | enabled unless `false` | Kafka instrumentation package | `tracing-opentelemetry-kafka/.../package-info.java:22` |
| `otel.instrumentation.kafka.wrapper` | enabled unless `false` | Automatic wrapping of `Producer`/`Consumer` beans | `KafkaTelemetryProducerTracingInstrumentation.java:32` |
| `otel.traces.exporter` | `none` (set by factory) | If set at all, disables the built-in Zipkin `SpanProcessor` | `OtelHttpClientSenderFactory.java:30` |
| `tracing.jaeger.enabled` | `false` | Jaeger tracer | `tracing-jaeger/.../package-info.java:24` |
| `tracing.zipkin.enabled` | `false` | Brave tracer | `BraveTracerConfiguration.java:43` |

## OpenTelemetry SDK (`otel.*`)

`DefaultOpenTelemetryFactory` passes every property under `otel` to the OpenTelemetry SDK autoconfiguration. Keys are lower-cased and `_` becomes `.`. Any property documented for `opentelemetry-sdk-extension-autoconfigure` can therefore be used, for example `otel.traces.exporter`, `otel.exporter.otlp.endpoint`, `otel.propagators` or `otel.traces.sampler`. The repository changes these defaults:

| Property | Default applied here |
|---|---|
| `otel.service.name` | `micronaut.application.name`, if set |
| `otel.traces.exporter` | `none` |
| `otel.metrics.exporter` | `none` |
| `otel.logs.exporter` | `none` |
| `otel.register.global` | `false`. When `true` and no global exists, the SDK is registered as `GlobalOpenTelemetry` |
| `otel.resource.attributes` | Also read as a single string property |

Exporter implementations (OTLP, GCP `exporter-auto` and so on) must be on the application classpath for the SPI to find them. The version catalog manages `com.google.cloud.opentelemetry:exporter-auto` and the AWS contrib artifacts, but no production module depends on them directly.

## OpenTelemetry instrumentation options

| Prefix / property | Type | Meaning |
|---|---|---|
| `otel.exclusions` | list of regex | Request paths not traced by the OTel HTTP filters |
| `otel.http.server.request-headers`, `otel.http.server.response-headers` | list | Headers captured as server span attributes |
| `otel.http.client.request-headers`, `otel.http.client.response-headers` | list | Headers captured as client span attributes |
| `tracing.http.server.path` | path pattern, default `/**` | Server filter mapping (used by both stacks) |
| `tracing.http.client.path` | path pattern, default `/**` | Client filter mapping (used by both stacks) |
| `otel.instrumentation.jdbc.*` | builder setters | Any `JdbcTelemetryBuilder.setXxx`, plus `statement-sanitization-enabled` |
| `otel.instrumentation.r2dbc.*` | builder setters | Any `R2dbcTelemetryBuilder.setXxx` |
| `otel.instrumentation.kafka.*` | see [Kafka](components/opentelemetry-kafka.md#configuration) | Header capture and topic filters |
| `otel.exporter.zipkin.*` | Zipkin sender + HTTP client | `url`, `urls`, `path` (default `/api/v2/spans`), `encoding`, `message-max-bytes`, `compression-enabled`, plus inherited `HttpClientConfiguration` options |

## Legacy stack (`tracing.*`)

| Prefix | Class | Notes |
|---|---|---|
| `tracing.exclusions` | `TracingExclusionsConfiguration` | Regex list for OpenTracing/Brave filters |
| `tracing.jaeger.*` | `JaegerConfiguration` | `enabled`, `expand-exception-logs`, `zipkin-shared-rpc-span`, `tracer-tags`, and nested `sampler.*`, `reporter.*`, `sender.*`. `JAEGER_*` environment variables also apply (`Configuration.fromEnv()`) |
| `tracing.zipkin.*` | `BraveTracerConfiguration` | `enabled` plus `brave.Tracing.Builder` properties. `sampler.probability` (default `0.1`) |
| `tracing.zipkin.http.*` | `BraveHttpClientSenderConfiguration` | Zipkin HTTP sender (same options as `otel.exporter.zipkin`) |
| `tracing.zipkin.reporter.*` | `AsyncReporterConfiguration` | `AsyncReporter.Builder` options |

## Secrets

No credentials are read by the code in this repository. Exporter authentication headers (for example OTLP headers) go through the generic `otel.*` pass-through, and `HttpClientConfiguration` options apply to the Zipkin sender. In both cases the application decides where they come from.
