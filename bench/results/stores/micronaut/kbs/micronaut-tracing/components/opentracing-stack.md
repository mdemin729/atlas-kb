---
title: OpenTracing stack (Brave, Jaeger, Zipkin sender)
summary: The OpenTracing-based modules tracing-opentracing, tracing-brave, tracing-brave-http, tracing-jaeger and tracing-zipkin-http-client, with their beans and configuration prefixes.
order: 30
sources:
  - tracing-brave/src/main/java/io/micronaut/tracing/brave/BraveTracerFactory.java
  - tracing-brave/src/main/java/io/micronaut/tracing/brave/BraveTracerConfiguration.java
  - tracing-jaeger/src/main/java/io/micronaut/tracing/jaeger/JaegerConfiguration.java
  - tracing-zipkin-http-client/src/main/java/io/micronaut/tracing/zipkin/http/client/HttpClientSenderFactory.java
---

# OpenTracing stack

| Module | Responsibility |
|---|---|
| `tracing-opentracing` | `DefaultTracer` (a fallback `Tracer` when none exists, `@Requires(missingBeans = Tracer.class)`), `OpenTracingServerFilter` / `OpenTracingClientFilter` (skipped for `NoopTracer`), `HttpHeadersTextMap`, `NewSpanTraceInterceptor`, `ContinueSpanInterceptor`, `OpenTracingPropagationContext` |
| `tracing-brave` | `BraveTracerFactory`: `Tracing` bean (`ZipkinSpanHandler`), `SpanCustomizer`, a `@Primary` OpenTracing `Tracer` via `BraveTracer`, registered with `GlobalTracer`; `AsyncReporter` when `tracing.zipkin.reporter` config exists and no `Reporter` bean; SLF4J MDC scope decorator (`log/`) |
| `tracing-brave-http` | `HttpTracingFactory`, `BraveTracingServerFilter`, `BraveTracingClientFilter` (Brave `HttpServerHandler`/`HttpClientHandler`) |
| `tracing-jaeger` | `JaegerTracerFactory` builds a `JaegerTracer` from `JaegerConfiguration` (`tracing.jaeger.*`, with `sampler`, `reporter`, `sender` sub-sections); requires `tracing.jaeger.enabled=true` |
| `tracing-zipkin-http-client` | `HttpClientSenderFactory` creates a Zipkin `Sender` over Micronaut's HTTP client (unless a `Sender` bean exists); `ZipkinServiceInstanceList` allows service-id based discovery |

## Configuration

- Brave: `tracing.zipkin.enabled=true` is required (`BraveTracerConfiguration`, prefix `tracing.zipkin`); sender at `tracing.zipkin.http`, reporter at `tracing.zipkin.reporter`, sampler at `tracing.zipkin.sampler`.
- Jaeger: `tracing.jaeger.enabled=true`.
- Path exclusions for filters: `tracing.exclusions` (`tracing-core`'s `TracingExclusionsConfiguration`).

## Notes

- Brave builds on `tracing-opentracing`; both Brave and Jaeger therefore expose the OpenTracing `Tracer` that the shared `@NewSpan`/`@ContinueSpan` interceptors use.
- Whether Jaeger and Brave can be active simultaneously is not determined from the repository.
