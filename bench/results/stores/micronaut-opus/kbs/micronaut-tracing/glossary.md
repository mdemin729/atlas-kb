---
title: Glossary
summary: Definitions of tracing and Micronaut terms used across this codebase - Instrumenter, PropagatedContext, span kinds, OpenTracing vs OpenTelemetry, Brave, Sender, BOM, @Requires gating.
order: 90
sources:
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/OpenTelemetryPropagationContext.java
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/instrument/util/MicronautCodeTelemetryFactory.java
  - tracing-annotation/src/main/java/io/micronaut/tracing/annotation/NewSpan.java
---

# Glossary

| Term | Meaning in this repository |
|---|---|
| **Span / trace** | A timed operation, and the tree of operations that make up one request across services. |
| **OpenTelemetry (OTel)** | The current CNCF tracing/metrics/logs standard. Used by all `tracing-opentelemetry*` modules. |
| **OpenTracing** | The older tracing API that OpenTelemetry replaced. Used by `tracing-opentracing`, `tracing-jaeger` and `tracing-brave`. |
| **Brave** | Zipkin's Java tracer library. `tracing-brave` bridges it to OpenTracing through `brave-opentracing`. |
| **Jaeger** | Tracing back end. `tracing-jaeger` uses the (deprecated upstream) Jaeger Java client over Thrift. |
| **Zipkin** | Tracing back end with the HTTP API `POST /api/v2/spans`. Reachable from both stacks through `HttpClientSender`. |
| **`Sender`** | `zipkin2.reporter.Sender`, the transport that ships encoded spans. Implemented here by `HttpClientSender`. |
| **`Instrumenter`** | OTel instrumentation-API object that decides whether to start a span (`shouldStart`), starts it (`start`), and ends it with the response or error (`end`). The modules build named instrumenters such as `micronautCodeTelemetryInstrumenter`, `micronautHttpServerTelemetryInstrumenter` and `micronautHttpClientTelemetryInstrumenter`. |
| **Instrumentation name** | Scope name on emitted spans and metrics: `io.micronaut.code`, `io.micronaut.http.server`, `io.micronaut.http.client`, `io.opentelemetry.micronaut-kafka-2.6`. |
| **`PropagatedContext`** | Micronaut core mechanism that carries context elements across threads and reactive operators. Each stack adds its own element (`OpenTelemetryPropagationContext`, `OpenTracingPropagationContext`, `BravePropagationContext`). |
| **`ThreadPropagatedContextElement`** | A `PropagatedContext` element that installs itself in a thread-local while active. For OTel this is `Context.makeCurrent()`. |
| **Propagator** | Encodes trace context into carrier headers (HTTP headers, Kafka record headers). For OTel, taken from `openTelemetry.getPropagators()`. |
| **`@NewSpan`** | Start a child span around a method. OTel span name is `Class.method`, or `method#value` if a value is given. |
| **`@ContinueSpan`** | Do not start a span, but add `@SpanTag` parameters to the current span. |
| **`@SpanTag`** | Method parameter whose `toString()` becomes a span attribute. `@SpanAttribute` (OTel) maps to it. |
| **`@WithSpan`** | OTel annotation, rewritten at compile time to `@NewSpan` by `WithSpanAnnotationTransformer`. |
| **Exclusions** | Regex list of URL paths not to trace: `otel.exclusions` (OTel) or `tracing.exclusions` (legacy). |
| **`@Requires`** | Micronaut conditional bean activation (classpath, property or bean presence). Every feature here is gated this way. |
| **`BeanCreatedEventListener`** | Micronaut hook used to wrap beans after creation (`DataSource`, Kafka `Producer`/`Consumer`, `SdkClientBuilder`, `UniversalConnectionPool`). |
| **BOM** | Maven "bill of materials" (`micronaut-tracing-bom`) that fixes versions of all modules and managed third-party libraries. |
| **UCP** | Oracle Universal Connection Pool. `tracing-opentelemetry-ucp` exports its pool metrics. |
| **X-Ray** | AWS tracing service. Supported through the X-Ray ID generator and the AWS SDK execution interceptor. |
