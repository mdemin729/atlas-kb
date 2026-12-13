---
title: OpenTelemetry modules
summary: How tracing-opentelemetry and its HTTP, gRPC, Kafka, JDBC, R2DBC, UCP and Zipkin-exporter add-ons create the SDK, instrument traffic and are configured.
order: 20
sources:
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/DefaultOpenTelemetryFactory.java
  - tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/server/OpenTelemetryServerFilter.java
  - tracing-opentelemetry-kafka/src/main/java/io/micronaut/tracing/opentelemetry/instrument/kafka/KafkaTelemetryConfiguration.java
  - tracing-opentelemetry-zipkin-exporter/src/main/java/io/micronaut/tracing/opentelemetry/exporter/zipkin/OtelHttpClientSenderFactory.java
---

# OpenTelemetry modules

## Core: `tracing-opentelemetry`

- `DefaultOpenTelemetryFactory` (`@Factory`) builds the `OpenTelemetry` bean. If a non-noop `GlobalOpenTelemetry` is already set it returns that. Otherwise it collects all `otel.*` properties from the Micronaut `Environment` (keys lowercased, `_` to `.`), sets `otel.service.name` from `micronaut.application.name` if absent, defaults `otel.traces.exporter`, `otel.metrics.exporter`, `otel.logs.exporter` to `none`, and feeds them to `AutoConfiguredOpenTelemetrySdk`. Optional beans `IdGenerator`, `SpanProcessor`, `Sampler`, `ResourceProvider` and any `OpenTelemetryBuilderCustomizer` are applied. `otel.register.global=true` registers it globally.
- `DefaultTelemetryTracer` provides a `@Primary` `io.opentelemetry.api.trace.Tracer` named after the application when no other `Tracer` exists.
- `interceptor/NewSpanOpenTelemetryTraceInterceptor` and `ContinueSpanOpenTelemetryTraceInterceptor` implement `@NewSpan` / `@ContinueSpan` from `tracing-annotation`.
- `idgenerator/xray/AwsXrayIdGeneratorFactory` (AWS X-Ray IDs, needs the contrib class on classpath); `xray/SdkClientBuilderListener` instruments AWS SDK v2 clients; `log/OpenTelemetryLogbackAppenderInstaller` installs the OTel Logback appender.
- `utils/OpenTelemetryReactorPropagation` bridges OTel `Context` and Reactor context.
- Whole package toggled by `micronaut.otel.enabled` (`OpenTelemetryConfigurationProperties`, prefix `micronaut.otel`).
- `tracing-opentelemetry-annotation`: `WithSpanAnnotationTransformer` converts OTel `@WithSpan` into `@NewSpan`; `SpanAttributeAnnotationMapper` does the same for `@SpanAttribute`.

## Add-ons

| Module | Key classes | Config prefix / switch |
|---|---|---|
| `tracing-opentelemetry-http` | `OpenTelemetryServerFilter`, `OpenTelemetryClientFilter`, `Micronaut*TelemetryFactory` (build `Instrumenter`s), `*AttributesGetter`, `HttpRequestGetter/Setter` | `otel.http.server`, `otel.http.client`, exclusions via `otel.exclusions` |
| `tracing-opentelemetry-grpc` | `GrpcClientTracingInterceptorFactory`, `GrpcServerTracingInterceptorFactory` (Micronaut gRPC is `compileOnly`) | requires `OpenTelemetry` bean |
| `tracing-opentelemetry-kafka` | `KafkaTelemetry`, producer/consumer interceptors and `*TracingInstrumentation` wrappers | `otel.instrumentation.kafka.*` (`enabled`, `wrapper`, `captured-headers`, `included-topics`, `excluded-topics`, `attribute-prefix`, `headers-as-lists`) |
| `tracing-opentelemetry-jdbc` | `DataSourceBeanCreatedEventListener` wraps `DataSource`s | `otel.instrumentation.jdbc.enabled` |
| `tracing-opentelemetry-r2dbc` | `R2dbcConnectionFactoryFactory` | `otel.instrumentation.r2dbc.enabled` |
| `tracing-opentelemetry-ucp` | Oracle UCP pool metrics (`UniversalConnectionPoolMetricsRegistry`, binder) | `otel.instrumentation.ucp.enabled` |
| `tracing-opentelemetry-zipkin-exporter` | `OtelHttpClientSenderFactory` makes a `BatchSpanProcessor` with `ZipkinSpanExporter` using a `Sender` bean; only active when `otel.traces.exporter` is not set | `otel.exporter.zipkin` (`OtelHttpClientSenderConfiguration`) |

## Server filter behaviour

`OpenTelemetryServerFilter` runs at `ServerFilterPhase.TRACING`. It marks the request with an "applied" attribute so the span is started once, skips excluded paths, starts an `Instrumenter` span, places an `OpenTelemetryPropagationContext` in `PropagatedContext` and Reactor context, and ends the span on response. Responses with status >= 400 or an `HttpAttributes.EXCEPTION` mark the span `StatusCode.ERROR`; after an error a "continue" attribute lets the filter re-enter for error-handling responses.
