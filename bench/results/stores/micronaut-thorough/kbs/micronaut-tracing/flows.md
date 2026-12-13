---
title: Runtime flows
summary: Sequence diagrams for startup wiring of the OpenTelemetry SDK, an instrumented HTTP request, and a @NewSpan method call.
order: 40
sources:
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/DefaultOpenTelemetryFactory.java
  - tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/server/OpenTelemetryServerFilter.java
  - tracing-opentelemetry-zipkin-exporter/src/main/java/io/micronaut/tracing/opentelemetry/exporter/zipkin/OtelHttpClientSenderFactory.java
---

# Runtime flows

## OpenTelemetry startup wiring

```mermaid
sequenceDiagram
    participant ctx as Micronaut context
    participant fac as DefaultOpenTelemetryFactory
    participant exp as OtelHttpClientSenderFactory
    participant sdk as AutoConfiguredOpenTelemetrySdk
    ctx->>exp: create SpanProcessor if otel.traces.exporter unset and Sender bean exists
    ctx->>fac: defaultOpenTelemetry with optional IdGenerator SpanProcessor Sampler Resource
    fac->>fac: reuse GlobalOpenTelemetry if non-noop
    fac->>sdk: otel.* properties plus defaults exporter none
    fac->>sdk: apply OpenTelemetryBuilderCustomizer beans
    sdk-->>ctx: OpenTelemetry bean
```

## Inbound HTTP request

```mermaid
sequenceDiagram
    participant c as Caller
    participant f as OpenTelemetryServerFilter
    participant i as Instrumenter
    participant h as Controller
    c->>f: request with propagation headers
    f->>f: skip if excluded path or already applied
    f->>i: start span from parent context
    f->>h: proceed with PropagatedContext and Reactor context
    h-->>f: response
    f->>i: end span, ERROR status if code 400 or higher or exception
    f-->>c: response
```

Outgoing calls through `OpenTelemetryClientFilter` read the propagated context and inject headers via `HttpRequestSetter`.

## @NewSpan method

At compile time `@WithSpan` is rewritten to `@NewSpan` (`WithSpanAnnotationTransformer`). At runtime `NewSpanOpenTelemetryTraceInterceptor` starts a span around the call (default name `Class.method`), tags parameters annotated `@SpanTag`, and ends the span when the call (including reactive return types) completes. `@ContinueSpan` only adds tags to the current span.
