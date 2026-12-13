---
title: Architecture
summary: Module map of the Micronaut Tracing multi-module Gradle build, how OpenTelemetry and OpenTracing stacks are layered, and the design decisions behind conditional wiring.
order: 10
sources:
  - settings.gradle
  - gradle/libs.versions.toml
  - tracing-opentelemetry/build.gradle
  - tracing-brave/build.gradle
  - tracing-opentracing/build.gradle
---

# Architecture

## Context

Micronaut Tracing is a set of libraries (not a deployable service). A Micronaut application adds one or more modules to its classpath; the modules register beans (tracers, filters, interceptors, exporters) that instrument the app's HTTP server/client, gRPC, Kafka, JDBC, R2DBC and Oracle UCP traffic, and ship spans to a tracing backend.

```mermaid
flowchart LR
    app["Micronaut application"]
    subgraph lib["micronaut-tracing modules"]
        otel["OpenTelemetry stack"]
        ot["OpenTracing stack (Brave, Jaeger)"]
    end
    backend["Tracing backend: Zipkin, Jaeger, OTLP, X-Ray, GCP"]
    peers["Instrumented systems: HTTP peers, gRPC, Kafka, databases"]
    app -->|"depends on"| lib
    lib -->|"instruments"| peers
    lib -->|"exports spans"| backend
```

## Modules

Defined in `settings.gradle`; published under group `io.micronaut.tracing` with artifact names `micronaut-<project name>` (`useStandardizedProjectNames = true`, e.g. `micronaut-tracing-core`).

```mermaid
flowchart TD
    annotation["tracing-annotation"]
    core["tracing-core"]
    zhc["tracing-zipkin-http-client"]
    subgraph otelStack["OpenTelemetry"]
        otel["tracing-opentelemetry"]
        otelAnn["tracing-opentelemetry-annotation"]
        otelHttp["tracing-opentelemetry-http"]
        otelGrpc["tracing-opentelemetry-grpc"]
        otelKafka["tracing-opentelemetry-kafka"]
        otelJdbc["tracing-opentelemetry-jdbc"]
        otelR2["tracing-opentelemetry-r2dbc"]
        otelUcp["tracing-opentelemetry-ucp"]
        otelZip["tracing-opentelemetry-zipkin-exporter"]
    end
    subgraph otStack["OpenTracing"]
        ot["tracing-opentracing"]
        jaeger["tracing-jaeger"]
        brave["tracing-brave"]
        braveHttp["tracing-brave-http"]
    end
    core --> annotation
    ot --> core
    jaeger --> ot
    brave --> ot
    brave --> zhc
    braveHttp --> brave
    otel --> annotation
    otel --> otelAnn
    otelAnn --> annotation
    otelHttp --> otel
    otelGrpc --> otel
    otelKafka --> otel
    otelJdbc --> otel
    otelR2 --> otel
    otelUcp --> otel
    otelZip --> otel
    otelZip --> zhc
```

| Module | Role |
|---|---|
| `tracing-annotation` | `@NewSpan`, `@ContinueSpan`, `@SpanTag` AOP annotations (`io.micronaut.tracing.annotation`) shared by both stacks |
| `tracing-core` | `TracingExclusionsConfiguration` (`tracing.exclusions`, path exclusion for filters); depends on `micronaut-http-client` |
| `tracing-zipkin-http-client` | Zipkin `Sender` that uses the Micronaut HTTP client (`HttpClientSenderFactory`, `ZipkinServiceInstanceList`) |
| `tracing-opentelemetry` | Core OTel integration: SDK bean, `Tracer`, span interceptors, propagation context, X-Ray ID generator, Logback appender. See [OpenTelemetry](components/opentelemetry.md) |
| `tracing-opentelemetry-annotation` | Compile-time transformer mapping `@WithSpan` to `@NewSpan` and `@SpanAttribute` to `@SpanTag` |
| `tracing-opentelemetry-http` | Server and client HTTP filters, instrumenters |
| `tracing-opentelemetry-grpc` / `-kafka` / `-jdbc` / `-r2dbc` / `-ucp` | Per-technology instrumentation |
| `tracing-opentelemetry-zipkin-exporter` | `SpanProcessor` exporting to Zipkin via the Micronaut-backed sender |
| `tracing-opentracing`, `tracing-jaeger`, `tracing-brave`, `tracing-brave-http` | Legacy OpenTracing stack. See [OpenTracing stack](components/opentracing-stack.md) |
| `tracing-bom` | BOM of the published modules |
| `test-suite-java/kotlin/groovy/python`, `tests:kotlin-tests` | Integration test projects (not published; the Python one holds documentation snippets per recent commit log, not further inspected) |

## Design decisions

- **Two parallel stacks.** OpenTelemetry (newer, `micronaut.otel` / `otel.*` properties) and OpenTracing via Brave or Jaeger (`tracing.zipkin.*`, `tracing.jaeger.*`). Both share the annotations from `tracing-annotation`, so application code is portable between them.
- **Classpath-driven activation.** Almost every bean is guarded by `@Requires(classes=...)`, `@Requires(beans=...)`, `@Requires(property=... .enabled)` or `missingBeans`, often at package level in `package-info.java`. Adding a module jar turns the feature on; `*.enabled=false` turns it off. User-provided beans (`Tracer`, `Sender`, `Sampler`, `IdGenerator`, `SpanProcessor`) take precedence.
- **Reactive context propagation.** Filters push the active span into Micronaut `PropagatedContext` (`OpenTelemetryPropagationContext`, `OpenTracingPropagationContext`, `BravePropagationContext`) and Reactor context, instead of relying on thread locals only.
- **Compile-time AOP.** Span annotations are Micronaut `@InterceptorBinding` annotations, so no runtime proxies or reflection; `-annotation` modules are annotation processors helpers.
- **Backend config via OTel autoconfigure.** `DefaultOpenTelemetryFactory` maps Micronaut `otel.*` environment properties onto `AutoConfiguredOpenTelemetrySdk`, defaulting traces/metrics/logs exporters to `none`.
- **Versions managed by BOMs** (`gradle/libs.versions.toml`): OTel BOMs including alpha ones, Brave BOM, zipkin-reporter BOM, and imported Micronaut catalogs (grpc, kafka, data, r2dbc, sql, reactor, serde).

## Directory layout

| Path | Contents |
|---|---|
| `tracing-*/src/main/java` | Module sources, package root `io.micronaut.tracing` |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.tracing-*` (base, module, tests, native-tests) |
| `src/main/docs/guide` | Asciidoc user guide (`opentelemetry/*.adoc`, `zipkin.adoc`, `jaeger.adoc`) |
| `config/` | Checkstyle, license header, `accepted-api-changes.json` for binary-compat checks |
| `.github/workflows` | CI, release, snapshot publish, GraalVM tests |
| `.agents/`, `.clinerules/` | Contributor/AI-agent guidance files (not part of the library) |
