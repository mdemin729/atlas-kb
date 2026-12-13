---
title: Micronaut Tracing
summary: Micronaut library modules adding distributed tracing (OpenTelemetry, Brave/Zipkin, Jaeger) to Micronaut applications via annotations, HTTP, gRPC, Kafka and database instrumentation.
order: 0
sources:
  - README.md
  - settings.gradle
---

# Micronaut Tracing

Micronaut Tracing is a multi-module Gradle build publishing `io.micronaut.tracing` libraries that add distributed tracing to Micronaut applications. Applications add the modules they need; beans are wired automatically by classpath and configuration.

It offers two stacks: a current OpenTelemetry integration (SDK bean, HTTP server/client filters, gRPC, Kafka, JDBC, R2DBC, Oracle UCP, AWS X-Ray, Zipkin exporter) and an OpenTracing-based one (Brave/Zipkin and Jaeger). Both share the `@NewSpan`, `@ContinueSpan` and `@SpanTag` annotations.

Technologies: Java, Micronaut 5 (AOP, `@Factory`/`@Requires` conditional beans), OpenTelemetry 1.64 / instrumentation 2.30, Brave, Jaeger, Gradle, GraalVM native tests.

```mermaid
flowchart LR
    app["Micronaut app"] --> lib["micronaut-tracing modules"]
    lib --> peers["HTTP, gRPC, Kafka, JDBC"]
    lib --> backend["Zipkin, Jaeger, OTLP"]
```

## Pages

- [Architecture](architecture.md): module map, dependency graph, design decisions, directory layout.
- [Interfaces](interfaces.md): published artifacts, annotations, config prefixes, consumed libraries and backends.
- [OpenTelemetry modules](components/opentelemetry.md): SDK factory, HTTP/gRPC/Kafka/JDBC/R2DBC/UCP instrumentation and Zipkin exporter.
- [OpenTracing stack](components/opentracing-stack.md): Brave, Jaeger, and Zipkin HTTP sender modules.
- [Runtime flows](flows.md): startup wiring, HTTP request tracing, `@NewSpan` handling.
- [Development](development.md): build, test, CI and release.
