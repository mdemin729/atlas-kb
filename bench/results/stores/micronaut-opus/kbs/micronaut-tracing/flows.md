---
title: Runtime flows
summary: Sequence diagrams for application startup (OpenTelemetry SDK creation), a traced inbound HTTP request through @NewSpan to an outbound HTTP client call, Kafka produce/consume, and Zipkin export.
order: 20
sources:
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/DefaultOpenTelemetryFactory.java
  - tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/server/OpenTelemetryServerFilter.java
  - tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/client/OpenTelemetryClientFilter.java
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/interceptor/NewSpanOpenTelemetryTraceInterceptor.java
  - tracing-opentelemetry-kafka/src/main/java/io/micronaut/tracing/opentelemetry/instrument/kafka/KafkaTelemetry.java
  - tracing-zipkin-http-client/src/main/java/io/micronaut/tracing/zipkin/http/client/HttpClientSender.java
---

# Runtime flows

All flows below use the OpenTelemetry stack. The OpenTracing/Brave flows have the same shape with different classes; see [OpenTracing stack](components/opentracing-stack.md).

## 1. Startup: creating the `OpenTelemetry` bean

```mermaid
sequenceDiagram
    participant ctx as Micronaut ApplicationContext
    participant fac as DefaultOpenTelemetryFactory
    participant glob as GlobalOpenTelemetry
    participant env as Environment
    participant sdk as AutoConfiguredOpenTelemetrySdk
    participant cust as OpenTelemetryBuilderCustomizer beans
    ctx->>fac: request OpenTelemetry bean
    fac->>glob: isSet and tracer provider not noop?
    alt agent or other code already registered a global SDK
        glob-->>fac: existing instance
        fac-->>ctx: return existing instance
    else no usable global
        fac->>env: getProperties otel RAW
        fac->>fac: normalise keys, default service name and exporters none
        fac->>sdk: builder with properties, resource, IdGenerator, SpanProcessor, Sampler
        fac->>cust: configure builder
        opt otel.register.global is true
            fac->>sdk: setResultAsGlobal
        end
        sdk-->>fac: OpenTelemetrySdk
        fac-->>ctx: OpenTelemetry bean
    end
    ctx->>ctx: DefaultTelemetryTracer creates Tracer named after the application
```

After this step, beans that depend on `OpenTelemetry` can be created: instrumenters, gRPC interceptors, `JdbcTelemetryConfiguration`, `KafkaTelemetry` and so on. `OpenTelemetryLogbackAppenderInstaller` installs the Logback appender on `StartupEvent`.

## 2. Inbound HTTP request → `@NewSpan` method → outbound HTTP call

```mermaid
sequenceDiagram
    participant caller as Upstream service
    participant sf as OpenTelemetryServerFilter
    participant ctrl as Controller
    participant nsi as NewSpanOpenTelemetryTraceInterceptor
    participant svc as Service method with NewSpan
    participant cf as OpenTelemetryClientFilter
    participant down as Downstream service
    caller->>sf: HTTP request with traceparent header
    sf->>sf: skip if excluded path or already applied
    sf->>sf: server instrumenter start, extract parent from headers
    sf->>ctrl: chain.proceed with PropagatedContext holding server span
    ctrl->>nsi: call service
    nsi->>nsi: code instrumenter start, child of server span
    nsi->>svc: proceed with propagated child context
    svc->>cf: HttpClient call
    cf->>cf: client instrumenter start, inject headers
    cf->>down: HTTP request with traceparent
    down-->>cf: response
    cf->>cf: instrumenter end, error status if failed
    cf-->>svc: response
    svc-->>nsi: result
    nsi->>nsi: instrumenter end on sync return, completion or publisher signal
    nsi-->>ctrl: result
    ctrl-->>sf: MutableHttpResponse
    sf->>sf: end span, ERROR if exception attribute or status 400 or higher
    sf-->>caller: response
```

The context gets from the filter to the controller to the client filter even when Reactor switches threads. That works because each step adds `OpenTelemetryPropagationContext` to Micronaut's `PropagatedContext` and writes it into the Reactor context (`ReactorPropagation.addPropagatedContext`). Micronaut makes the OTel `Context` current again on whichever thread resumes the work (`OpenTelemetryPropagationContext.updateThreadContext`).

Header format: injection and extraction use `openTelemetry.getPropagators()`. The SDK autoconfiguration controls which propagators are active (`otel.propagators`). The upstream SDK defaults to W3C `tracecontext,baggage`. That default comes from the SDK, not from this repository.

## 3. Kafka produce and consume

```mermaid
sequenceDiagram
    participant app as Producer code
    participant wp as MicronautOtelKafkaProducer
    participant kt as KafkaTelemetry
    participant broker as Kafka broker
    participant wc as MicronautOtelKafkaConsumer
    participant listener as KafkaListener
    app->>wp: send record
    wp->>kt: excludeTopic or producer filter rejects?
    kt->>kt: producer instrumenter start, inject context into record headers
    kt->>broker: producer send with ProducerCallback
    broker-->>kt: callback onCompletion
    kt->>kt: producer instrumenter end with RecordMetadata
    wc->>broker: poll
    broker-->>wc: ConsumerRecords
    wc->>kt: buildAndFinishSpan for records passing filters
    kt->>kt: per record process span start and end, parent from headers
    wc-->>listener: records
```

The consumer span is started and finished during `poll`. It does not wrap the listener's processing time. Details are in [Kafka instrumentation](components/opentelemetry-kafka.md).

## 4. Exporting spans to Zipkin

```mermaid
sequenceDiagram
    participant sp as BatchSpanProcessor
    participant ex as ZipkinSpanExporter
    participant snd as HttpClientSender
    participant lb as LoadBalancerResolver
    participant zk as Zipkin server
    sp->>ex: export batch
    ex->>snd: sendSpans encoded spans
    snd->>lb: resolve service id zipkin, first call only
    lb-->>snd: LoadBalancer over configured urls
    snd->>zk: POST /api/v2/spans JSON
    zk-->>snd: 202 Accepted or error
    snd-->>ex: success, or failure on status 400 or higher
```

This flow is active when `tracing-opentelemetry-zipkin-exporter` is on the classpath and `otel.traces.exporter` is **not** set. `OtelHttpClientSenderConfiguration` has no `@Requires`, so the `Sender` bean exists as soon as the module is present. Without `otel.exporter.zipkin.url` it targets the default `http://localhost:9411`. Brave uses the same `HttpClientSender` through `AsyncReporter` when `tracing.zipkin.http.*` is configured.
