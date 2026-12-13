---
title: OpenTelemetry core
summary: How tracing-opentelemetry builds the OpenTelemetry SDK bean, the Tracer, the @NewSpan/@ContinueSpan/@WithSpan interceptors, AWS X-Ray hooks, the Logback appender and the Zipkin exporter.
order: 30
sources:
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/DefaultOpenTelemetryFactory.java
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/DefaultTelemetryTracer.java
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/OpenTelemetryPropagationContext.java
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/interceptor/NewSpanOpenTelemetryTraceInterceptor.java
  - tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/interceptor/ContinueSpanOpenTelemetryTraceInterceptor.java
  - tracing-opentelemetry-annotation/src/main/java/io/micronaut/tracing/opentelemetry/processing/WithSpanAnnotationTransformer.java
  - tracing-annotation/src/main/java/io/micronaut/tracing/annotation/NewSpan.java
  - tracing-opentelemetry-zipkin-exporter/src/main/java/io/micronaut/tracing/opentelemetry/exporter/zipkin/OtelHttpClientSenderFactory.java
---

# OpenTelemetry core

This page covers `tracing-opentelemetry`, the module every other OpenTelemetry module depends on. It also covers the two small modules that feed it: `tracing-annotation` and `tracing-opentelemetry-annotation`. The Zipkin exporter module (`tracing-opentelemetry-zipkin-exporter`) is described at the end.

The whole `io.micronaut.tracing.opentelemetry` package is disabled when `micronaut.otel.enabled=false` (`tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/package-info.java:22`, `conf/OpenTelemetryConfigurationProperties.java`).

## Public surface

| Type | Kind | Purpose |
|---|---|---|
| `io.opentelemetry.api.OpenTelemetry` bean | produced by `DefaultOpenTelemetryFactory` | The SDK instance every instrumentation module injects |
| `io.opentelemetry.api.trace.Tracer` bean | produced by `DefaultTelemetryTracer` | `openTelemetry.getTracer(<micronaut.application.name>)`, `@Primary`, only if no other `Tracer` bean exists |
| `OpenTelemetryBuilderCustomizer` | user-implemented bean (since 7.1.0) | Receives the `AutoConfiguredOpenTelemetrySdkBuilder` before `build()` |
| `ResourceProvider` | user-implemented bean | Its `Resource` is merged into the SDK resource |
| `IdGenerator`, `SpanProcessor`, `Sampler` beans | optional user beans | Applied to the tracer provider when present |
| `OpenTelemetryPropagationContext` | `@Internal` record | Bridges the OTel `Context` into Micronaut `PropagatedContext` |
| `OpenTelemetryReactorPropagation.currentContext(ContextView)` | `@Experimental` utility | Reads the OTel context from a Reactor `ContextView`, falling back to `Context.current()` |
| `OpenTelemetryExclusionsConfiguration` | config `otel.exclusions` | Regex list of URI paths that the HTTP filters do not trace |
| `@NewSpan`, `@ContinueSpan`, `@SpanTag` | annotations in `tracing-annotation` | AOP interceptor bindings (`InterceptorKind.AROUND`) |
| `@WithSpan`, `@SpanAttribute` | OpenTelemetry annotations | Rewritten at compile time to `@NewSpan` / `@SpanTag` |

## Building the SDK: `DefaultOpenTelemetryFactory`

`DefaultOpenTelemetryFactory.defaultOpenTelemetry` (`tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/DefaultOpenTelemetryFactory.java:69`) runs these steps:

1. **Reuse an existing global SDK.** If `GlobalOpenTelemetry.isSet()` and its tracer provider is not `TracerProvider.noop()`, that instance is returned unchanged. This is what happens when the OpenTelemetry Java agent is attached.
2. **Collect `otel.*` properties** from the Micronaut `Environment` in raw form. Keys are lower-cased and `_` becomes `.`, so values set as environment variables such as `OTEL_TRACES_EXPORTER` map onto SDK property names.
3. **Apply defaults:** `otel.service.name` falls back to `micronaut.application.name`, and `otel.traces.exporter`, `otel.metrics.exporter` and `otel.logs.exporter` all default to `none`.
4. If `otel.register.global=true` and no global is set yet, call `setResultAsGlobal()`.
5. Add a resource customizer (merges `ResourceProvider.resource()`), the properties supplier, and a tracer-provider customizer that applies the optional `IdGenerator`, `SpanProcessor` and `Sampler` beans.
6. Invoke every `OpenTelemetryBuilderCustomizer` bean, then `build().getOpenTelemetrySdk()`.

A `@PreDestroy` hook calls `GlobalOpenTelemetry.resetForTest()` when the `test` environment is active.

Because exporters default to `none`, spans are only exported once you either set `otel.traces.exporter`, which the SDK autoconfiguration resolves through SPI on the classpath, or provide a `SpanProcessor` bean. The Zipkin exporter module does the latter.

## Method-level tracing: interceptors

```mermaid
flowchart LR
    withspan["@WithSpan (OTel)"] -->|"WithSpanAnnotationTransformer<br/>(compile time)"| newspan["@NewSpan"]
    spanattr["@SpanAttribute (OTel)"] -->|"SpanAttributeAnnotationMapper"| spantag["@SpanTag"]
    newspan --> nsi["NewSpanOpenTelemetryTraceInterceptor"]
    cont["@ContinueSpan"] --> csi["ContinueSpanOpenTelemetryTraceInterceptor"]
    nsi --> instr["Instrumenter ClassAndMethod<br/>named micronautCodeTelemetryInstrumenter"]
    csi --> tag["tagArguments: SpanTag params to span attributes"]
    nsi --> tag
```

- `tracing-opentelemetry-annotation` registers `WithSpanAnnotationTransformer` and `SpanAttributeAnnotationMapper` through `META-INF/services/io.micronaut.inject.annotation.AnnotationTransformer` / `AnnotationMapper`. They run inside the Micronaut annotation processor, so this module must be on the **annotation processor path** of the application (the test suites use `testAnnotationProcessor`).
- `MicronautCodeTelemetryFactory` builds a `@Prototype` `Instrumenter<ClassAndMethod, Object>` named `micronautCodeTelemetryInstrumenter`. Its instrumentation name is `io.micronaut.code` and its span names come from `CodeSpanNameExtractor`. It also adds `HttpClientMetrics` as operation metrics (`tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/instrument/util/MicronautCodeTelemetryFactory.java:54`).
- `NewSpanOpenTelemetryTraceInterceptor` (`tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/interceptor/NewSpanOpenTelemetryTraceInterceptor.java:69`):
  - The span name is `Class.method`. If `@NewSpan("x")` gives a value, the name becomes `method#x`.
  - The interceptor starts a context and propagates it through `PropagatedContext`, then tags the `@SpanTag` arguments.
  - It ends the span according to the return type. A `Publisher` ends on every `onNext`, on completion and on error (wrapped in `Flux`). A `CompletionStage` ends in `whenComplete`. A synchronous method ends right after `proceed()`.
- `ContinueSpanOpenTelemetryTraceInterceptor` does not create a span. If there is a current context (detected as `Context.current().toString()` not equal to `"{}"`), it adds the `@SpanTag` arguments to `Span.current()`.
- Both interceptors run at `InterceptPhase.TRACE`.

## AWS integration

| Class | Activates when | Effect |
|---|---|---|
| `idgenerator/xray/AwsXrayIdGeneratorFactory` | `io.opentelemetry.contrib:opentelemetry-aws-xray` on classpath | Registers `AwsXrayIdGenerator.getInstance()` as the `IdGenerator` (`@Replaces(IdGenerator.class)`) |
| `xray/SdkClientBuilderListener` | `opentelemetry-aws-sdk-2.2` and AWS SDK `sdk-core` on classpath | On every `SdkClientBuilder` bean creation, adds `AwsSdkTelemetry.create(openTelemetry).createExecutionInterceptor()` |

Both libraries are `compileOnly` in `tracing-opentelemetry/build.gradle`. The application has to add them.

## Logback appender

`log/OpenTelemetryLogbackAppenderInstaller` listens for `StartupEvent` and calls `OpenTelemetryAppender.install(openTelemetry)`. It activates when `opentelemetry-logback-appender-1.0` is on the classpath and `micronaut.otel.enabled` is not `false`. Log records then reach the SDK's logs pipeline, which needs `otel.logs.exporter` to be set before they go anywhere.

## Zipkin exporter module

`tracing-opentelemetry-zipkin-exporter` connects the OTel SDK to a Zipkin server through the Micronaut HTTP client:

- `OtelHttpClientSenderConfiguration` (`otel.exporter.zipkin.*`) extends `HttpClientSenderConfiguration` from `tracing-zipkin-http-client`. That makes a `HttpClientSenderFactory` produce a `zipkin2.reporter.Sender` (`HttpClientSender`), described in [OpenTracing stack](opentracing-stack.md#zipkin-http-sender).
- `OtelHttpClientSenderFactory` produces `BatchSpanProcessor(ZipkinSpanExporter.setSender(sender))` as a `SpanProcessor` bean. `DefaultOpenTelemetryFactory` picks it up. The factory is active only when **`otel.traces.exporter` is not set** and a `Sender` bean exists (`OtelHttpClientSenderFactory.java:30`).
- `OtelHttpClientSenderConfiguration` has no `@Requires`. Adding the module is therefore enough to export to Zipkin, with the URL defaulting to `http://localhost:9411`. Setting `otel.traces.exporter` to any value switches this path off.
- `opentelemetry-exporter-zipkin` is included with `zipkin-sender-okhttp3` excluded, so OkHttp is not pulled in.

## Non-obvious behaviour

- The `Tracer` bean is created only when no other `Tracer` bean exists, so a user-defined `Tracer` wins. Interceptors and the server filter `@Requires(beans = Tracer.class)`.
- `@NewSpan` on a reactive method can end the span several times (once per `onNext`, plus completion). `Instrumenter.end` on an already ended span is handled by the SDK. The code does not prevent it.
- `OpenTelemetryReactorPropagation` is marked `@Experimental`.
