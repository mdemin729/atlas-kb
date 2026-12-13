---
title: Micronaut Tracing
summary: Micronaut library modules that add distributed tracing to Micronaut apps via OpenTelemetry (HTTP, gRPC, JDBC, R2DBC, Kafka, Oracle UCP, Zipkin export) and legacy OpenTracing with Jaeger or Brave/Zipkin.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
---

# Micronaut Tracing

**micronaut-tracing** (`micronaut-projects/micronaut-tracing`, version 8.3.0 at this commit) is a set of Java library modules that add distributed tracing to applications built on the Micronaut framework. You add one or more `io.micronaut.tracing:micronaut-tracing-*` artifacts to an application. At startup Micronaut's dependency injection activates their beans, which then:

- create an OpenTelemetry SDK (or reuse one installed by the Java agent);
- trace incoming and outgoing HTTP requests, gRPC calls, JDBC and R2DBC database access, Kafka producers and consumers, and AWS SDK clients;
- turn `@NewSpan` / `@WithSpan` methods into spans;
- export spans, for example to Zipkin through Micronaut's own HTTP client.

Two tracing stacks live side by side. The **OpenTelemetry** modules are the current, maintained path. The **OpenTracing** modules (with Jaeger or Brave/Zipkin back ends) date from Micronaut 1.x and are kept for compatibility. Both share the `@NewSpan`, `@ContinueSpan` and `@SpanTag` annotations and the Zipkin HTTP sender.

The repository contains no deployable service. It produces Maven artifacts, a BOM and an Asciidoc user guide (`src/main/docs/guide`).

**Main technologies:** Java (built with JDK 25; the minimum target version is set by the shared Micronaut build plugin and was not determined from this repository), Gradle with the Micronaut build plugins, Micronaut 5 (core 5.2.9), OpenTelemetry Java 1.64.0 with instrumentation 2.30.0, OpenTracing 0.33.0, Jaeger client 1.8.1, Brave 6.3.1, Zipkin reporter 3.5.3, Reactor, and Spock/JUnit tests with Kotlin, Groovy and Python doc test suites.

## Context

```mermaid
flowchart LR
    app["Micronaut application"]
    subgraph lib["micronaut-tracing modules"]
        otel["OpenTelemetry stack"]
        legacy["OpenTracing stack<br/>(Jaeger, Brave)"]
    end
    zipkin["Zipkin server"]
    otlp["OTel exporter targets<br/>(OTLP etc. via SDK autoconfigure)"]
    jaeger["Jaeger"]
    peers["Other services<br/>(trace headers)"]
    app -->|"depends on"| lib
    otel -->|"POST /api/v2/spans"| zipkin
    otel --> otlp
    legacy --> zipkin
    legacy --> jaeger
    app <-->|"HTTP / gRPC / Kafka headers"| peers
```

## Pages

- [Architecture](architecture.md): C4-style view of micronaut-tracing, covering the two tracing stacks (OpenTelemetry and legacy OpenTracing/Brave/Jaeger), the module dependency graph, design decisions and the directory layout.
- [Interfaces](interfaces.md): what micronaut-tracing provides (the `io.micronaut.tracing` Maven artifacts, annotations, extension beans, HTTP filters) and what it consumes (Micronaut, OpenTelemetry, OpenTracing, Brave and Jaeger libraries, the Zipkin span API).
- [Runtime flows](flows.md): sequence diagrams for startup (OpenTelemetry SDK creation), a traced inbound HTTP request through `@NewSpan` to an outbound HTTP client call, Kafka produce/consume, and Zipkin export.
- [OpenTelemetry core](components/opentelemetry-core.md): how `tracing-opentelemetry` builds the OpenTelemetry SDK bean, the Tracer, the `@NewSpan`/`@ContinueSpan`/`@WithSpan` interceptors, the AWS X-Ray hooks, the Logback appender and the Zipkin exporter.
- [OpenTelemetry instrumentation modules](components/opentelemetry-instrumentation.md): HTTP server/client filters, gRPC interceptors, JDBC `DataSource` wrapping, R2DBC `ConnectionFactory` replacement and Oracle UCP pool metrics, with how each module hooks into Micronaut and when it activates.
- [Kafka instrumentation](components/opentelemetry-kafka.md): how `tracing-opentelemetry-kafka` wraps Micronaut Kafka producers and consumers (or uses Kafka interceptors) to create spans and propagate trace context in record headers, plus topic and header filtering.
- [OpenTracing stack (Jaeger, Brave, Zipkin sender)](components/opentracing-stack.md): the legacy modules `tracing-core` and `tracing-opentracing` (filters and interceptors), the Jaeger tracer, the Brave/Zipkin tracer and HTTP filters, and the Micronaut-HttpClient-based Zipkin `Sender`.
- [Configuration reference](configuration.md): every configuration prefix the modules read (`micronaut.otel`, `otel.*`, `otel.instrumentation.*`, `otel.exporter.zipkin`, `tracing.*`), with defaults and the switches that gate each feature.
- [Development, build and release](development.md): how to build and test with Gradle (JDK 25, convention plugins, version catalog), the multi-language doc test suites, binary-compatibility checks, and the GitHub Actions CI/release pipeline.
- [Glossary](glossary.md): tracing and Micronaut terms used across the codebase, such as Instrumenter, PropagatedContext, OpenTracing vs OpenTelemetry, Brave, Sender, BOM and `@Requires` gating.
