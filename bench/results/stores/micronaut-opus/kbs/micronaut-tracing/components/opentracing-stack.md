---
title: OpenTracing stack (Jaeger, Brave, Zipkin sender)
summary: Legacy OpenTracing modules - tracing-core, tracing-opentracing filters/interceptors, Jaeger tracer, Brave/Zipkin tracer and HTTP filters, and the Micronaut-HttpClient-based Zipkin Sender shared with OpenTelemetry.
order: 60
sources:
  - tracing-core/src/main/java/io/micronaut/tracing/opentracing/instrument/http/TracingExclusionsConfiguration.java
  - tracing-opentracing/src/main/java/io/micronaut/tracing/opentracing/DefaultTracer.java
  - tracing-opentracing/src/main/java/io/micronaut/tracing/opentracing/instrument/http/OpenTracingServerFilter.java
  - tracing-opentracing/src/main/java/io/micronaut/tracing/opentracing/instrument/http/OpenTracingClientFilter.java
  - tracing-opentracing/src/main/java/io/micronaut/tracing/opentracing/interceptor/NewSpanTraceInterceptor.java
  - tracing-jaeger/src/main/java/io/micronaut/tracing/jaeger/JaegerTracerFactory.java
  - tracing-jaeger/src/main/java/io/micronaut/tracing/jaeger/JaegerConfiguration.java
  - tracing-brave/src/main/java/io/micronaut/tracing/brave/BraveTracerFactory.java
  - tracing-brave/src/main/java/io/micronaut/tracing/brave/BraveTracerConfiguration.java
  - tracing-brave-http/src/main/java/io/micronaut/tracing/brave/http/BraveTracingServerFilter.java
  - tracing-zipkin-http-client/src/main/java/io/micronaut/tracing/zipkin/http/client/HttpClientSender.java
---

# OpenTracing stack (Jaeger, Brave, Zipkin sender)

These modules implement tracing through the OpenTracing API (`io.opentracing:opentracing-api` 0.33.0). The code dates from Micronaut 1.0 (`@since 1.0`). It is still built and published, but OpenTracing itself is end-of-life upstream. New work in this repository goes into the [OpenTelemetry modules](opentelemetry-core.md).

```mermaid
flowchart TD
    core["tracing-core<br/>TracingExclusionsConfiguration (tracing.exclusions)"]
    otr["tracing-opentracing<br/>filters, interceptors, NoopTracer default"]
    jae["tracing-jaeger<br/>JaegerTracerFactory"]
    brave["tracing-brave<br/>BraveTracerFactory, AsyncReporter"]
    bhttp["tracing-brave-http<br/>Brave HTTP filters"]
    zhc["tracing-zipkin-http-client<br/>HttpClientSender, ZipkinServiceInstanceList"]
    otr --> core
    jae --> otr
    brave --> otr
    brave --> zhc
    bhttp --> brave
```

## tracing-core

Despite its name, it contains just one class: `TracingExclusionsConfiguration` (prefix `tracing`, property `tracing.exclusions`), a list of regexes matched against request paths (`tracing-core/src/main/java/io/micronaut/tracing/opentracing/instrument/http/TracingExclusionsConfiguration.java`). It is used by the OpenTracing and Brave HTTP filters. The OpenTelemetry filters use the parallel `otel.exclusions` instead.

## tracing-opentracing

| Class | Role |
|---|---|
| `DefaultTracer` | Registers `NoopTracerFactory.create()` as the `@Primary` `io.opentracing.Tracer` when no other `Tracer` bean exists |
| `OpenTracingServerFilter` | Path `${tracing.http.server.path:/**}`, phase `TRACING`. Extracts the parent `SpanContext` from request headers (or uses the active span), starts a server span, propagates `OpenTracingPropagationContext`, injects the span context into **response** headers, sets response or error tags, and finishes the span on terminate |
| `OpenTracingClientFilter` | Path `${tracing.http.client.path:/**}`. Starts a client span as a child of the active span, injects it into request headers through `HttpHeadersTextMap`, and tags the response or `HttpClientResponseException` |
| `NewSpanTraceInterceptor` | `@NewSpan`: span named by the annotation value or `SimpleClassName.method`, child of the active span. Handles Publisher, CompletionStage and synchronous results |
| `ContinueSpanInterceptor` | `@ContinueSpan`: adds `@SpanTag` arguments to the active span |
| `TraceRequestAttributes` | Request attribute keys (`CURRENT_SPAN`, `CURRENT_SPAN_CONTEXT`) |

Both filters `@Requires(missingBeans = NoopTracer.class)`. With only `tracing-opentracing` on the classpath (and therefore the no-op default), no HTTP filters are registered. A real tracer is needed, which means Jaeger or Brave.

## tracing-jaeger

Active when `io.jaegertracing.Configuration` is on the classpath **and** `tracing.jaeger.enabled=true` (`package-info.java`). The default is `false`.

- `JaegerConfiguration` (`tracing.jaeger.*`) sets the system property `JAEGER_SERVICE_NAME` to `micronaut.application.name` if it is not already set, then starts from `io.jaegertracing.Configuration.fromEnv()`. That means the standard `JAEGER_*` environment variables apply. Nested `sampler`, `reporter` and `sender` configuration classes map onto the Jaeger builders. The class also adds the flags `expand-exception-logs` and `zipkin-shared-rpc-span`.
- `JaegerTracerFactory` produces the `Configuration`, the `JaegerTracer.Builder` and the `Tracer`. It accepts optional `Reporter`, `Sampler` and `ScopeManager` beans and defaults to `MDCScopeManager`, which puts trace IDs into the SLF4J MDC. It registers the tracer with `GlobalTracer.registerIfAbsent` and closes it on shutdown. Subclasses can override `customizeConfiguration(Configuration)`.
- The Jaeger client uses Thrift. `tracing-jaeger/build.gradle` forces newer `libthrift`, `httpclient5`/`httpcore5`, `gson` and `okio` to fix published CVEs in the transitive tree.

## tracing-brave and tracing-brave-http

Active when Brave is on the classpath **and** `tracing.zipkin.enabled=true` (`BraveTracerConfiguration.java:43`). The default is `false`.

- `BraveTracerConfiguration` (`tracing.zipkin.*`) exposes `brave.Tracing.Builder` through `@ConfigurationBuilder`. The defaults are `localServiceName` = application name and `CountingSampler` at probability `0.1` (configurable as `tracing.zipkin.sampler.probability`). It injects optional `Sampler`, `Propagation.Factory`, `Clock` and `CurrentTraceContext` beans.
- `BraveTracerConfiguration.BraveHttpClientSenderConfiguration` (`tracing.zipkin.http.*`) extends `HttpClientSenderConfiguration`, so setting any `tracing.zipkin.http` property activates the Zipkin HTTP sender described below.
- `AsyncReporterConfiguration` (`tracing.zipkin.reporter.*`) wraps `AsyncReporter.Builder(sender)` when a `Sender` bean exists.
- `BraveTracerFactory` builds `Tracing` with a `ZipkinSpanHandler` around the reporter (or a no-op reporter), a `SpanCustomizer`, and a `@Primary` OpenTracing `Tracer` via `BraveTracer.create(tracing)`, registered globally.
- `log/Slf4jCurrentTraceContextFactory` provides a `ThreadLocalCurrentTraceContext` decorated with `Slf4jScopeDecorator`, which writes trace IDs to the MDC.
- `tracing-brave-http`: `HttpTracingFactory` builds `HttpTracing`, `HttpServerHandler` and `HttpClientHandler`. `BraveTracingServerFilter` and `BraveTracingClientFilter` `@Replaces` the OpenTracing filters and use Brave's native HTTP handlers and `BravePropagationContext`.

## Zipkin HTTP sender

`tracing-zipkin-http-client` is shared by both stacks. Brave uses it through `tracing.zipkin.http`, and OpenTelemetry through `otel.exporter.zipkin` (see [OpenTelemetry core](opentelemetry-core.md#zipkin-exporter-module)).

- `HttpClientSenderConfiguration` is an **abstract** `HttpClientConfiguration`. A concrete subclass with its own `@ConfigurationProperties` prefix activates the module. Its `HttpClientSender.Builder` is bound with an empty prefix, which gives the properties `url`, `urls`, `server`, `path`, `encoding`, `message-max-bytes` and `compression-enabled`. The connection pool configuration is always a fresh default `ConnectionPoolConfiguration`.
- `ZipkinServiceInstanceList` registers a Micronaut service ID **`zipkin`** whose instances are the configured server URIs. The default is `http://localhost:9411`.
- `HttpClientSenderFactory` creates the `zipkin2.reporter.Sender` bean unless one already exists.
- `HttpClientSender` (deprecated since 7.0.0) resolves a `LoadBalancer` for service `zipkin` and creates a `DefaultHttpClient` lazily on first use. `sendSpans` POSTs the encoded spans to `path`, which defaults to **`/api/v2/spans`**, with JSON encoding by default. `check()` POSTs an empty list. Responses with status 400 or above count as failures.
