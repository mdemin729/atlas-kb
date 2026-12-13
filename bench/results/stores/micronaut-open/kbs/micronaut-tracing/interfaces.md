---
title: Interfaces
summary: Published Maven artifacts, annotations, configuration prefixes and the external libraries, backends and Micronaut modules that micronaut-tracing consumes.
order: 15
sources:
  - settings.gradle
  - gradle/libs.versions.toml
  - tracing-opentelemetry/build.gradle
  - tracing-brave/build.gradle
  - tracing-jaeger/build.gradle
provides:
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-core"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-annotation"
    note: "@NewSpan, @ContinueSpan, @SpanTag"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-bom"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-zipkin-http-client"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-opentelemetry"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-opentelemetry-annotation"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-opentelemetry-grpc"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-opentelemetry-http"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-opentelemetry-jdbc"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-opentelemetry-kafka"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-opentelemetry-r2dbc"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-opentelemetry-ucp"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-opentelemetry-zipkin-exporter"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-opentracing"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-jaeger"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-brave"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-brave-http"
consumes:
  - kind: package
    name: "io.micronaut:micronaut-http-client"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.opentelemetry:opentelemetry-api"
  - kind: package
    name: "io.opentelemetry:opentelemetry-sdk-extension-autoconfigure"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-instrumentation-api"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-grpc-1.6"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-kafka-clients-common"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-jdbc"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-r2dbc-1.0"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-oracle-ucp-11.2"
  - kind: package
    name: "io.opentelemetry:opentelemetry-exporter-zipkin"
  - kind: package
    name: "io.micronaut.kafka:micronaut-kafka"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc"
  - kind: package
    name: "io.micronaut.r2dbc:micronaut-r2dbc-core"
  - kind: package
    name: "io.opentracing:opentracing-api"
  - kind: package
    name: "io.opentracing.brave:brave-opentracing"
  - kind: package
    name: "io.zipkin.reporter2:zipkin-reporter"
  - kind: package
    name: "io.zipkin.brave:brave-instrumentation-http"
  - kind: package
    name: "io.jaegertracing:jaeger-thrift"
  - kind: service
    name: "Zipkin"
    note: Spans POSTed by the Zipkin sender (tracing.zipkin.http, otel.exporter.zipkin)
  - kind: service
    name: "Jaeger"
    note: Spans sent by JaegerTracer (tracing.jaeger.sender)
---

# Interfaces

The repository exposes no network endpoints, topics or CLI. Its interface is a set of Maven artifacts, annotations, beans and configuration properties.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.tracing:micronaut-tracing-*` (17 artifacts listed in frontmatter) | One artifact per Gradle project; names follow `micronaut-<project>` (standardized names). Group is not explicitly verified in a build file read here, but README's Maven Central badge uses `io.micronaut.tracing:micronaut-tracing-core` | `settings.gradle`, `README.md` |
| annotation | `@NewSpan`, `@ContinueSpan`, `@SpanTag` | AOP interceptor bindings in `io.micronaut.tracing.annotation` | `tracing-annotation/src/main/java/io/micronaut/tracing/annotation/NewSpan.java` |
| annotation mapping | `@WithSpan`, `@SpanAttribute` (OTel) | Mapped to the above at compile time | `tracing-opentelemetry-annotation/.../WithSpanAnnotationTransformer.java` |
| bean | `OpenTelemetry`, `Tracer` (OTel) | Created if absent | `DefaultOpenTelemetryFactory.java`, `DefaultTelemetryTracer.java` |
| bean | `Tracing`, OpenTracing `Tracer`, `SpanCustomizer` (Brave) | `BraveTracerFactory.java` | |
| bean | `JaegerTracer` | `JaegerTracerFactory.java` | |
| extension point | `OpenTelemetryBuilderCustomizer`, `ResourceProvider` | Implement as beans to customise the SDK | `tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/` |
| config | `micronaut.otel.*`, `otel.*`, `otel.http.server`, `otel.http.client`, `otel.instrumentation.{kafka,jdbc,r2dbc,ucp}.*`, `otel.exporter.zipkin`, `tracing.zipkin.*`, `tracing.jaeger.*`, `tracing.exclusions` | `@ConfigurationProperties` prefixes | respective `*Configuration.java` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.opentelemetry:*` and `io.opentelemetry.instrumentation:*` | API, SDK autoconfigure, instrumentation for grpc, kafka, jdbc, r2dbc, oracle-ucp, AWS SDK; versions from OTel BOMs (1.64.0 / 2.30.0) | `gradle/libs.versions.toml`, `tracing-opentelemetry/build.gradle` |
| package | `io.opentelemetry:opentelemetry-exporter-zipkin` | Used by Zipkin exporter module | `tracing-opentelemetry-zipkin-exporter/build.gradle` |
| package | `io.opentracing:opentracing-api`, `opentracing-util` | | `tracing-opentracing/build.gradle` |
| package | `io.zipkin.brave:*`, `io.opentracing.brave:brave-opentracing`, `io.zipkin.reporter2:zipkin-reporter(-brave)` | | `tracing-brave/build.gradle`, `tracing-brave-http/build.gradle` |
| package | `io.jaegertracing:jaeger-thrift`, `org.apache.thrift:libthrift`, Apache HttpClient 5, gson, okio | | `tracing-jaeger/build.gradle` |
| package | `io.micronaut:micronaut-http-client`, `micronaut-router`, `micronaut-context`, `micronaut-core-reactive` | | module build files |
| package | `io.micronaut.reactor:micronaut-reactor`, `io.micronaut.kafka:micronaut-kafka`, `io.micronaut.sql:micronaut-jdbc`, `micronaut-jdbc-ucp`, `io.micronaut.data:micronaut-data-jdbc`, `io.micronaut.r2dbc:micronaut-r2dbc-core` | | module build files |
| package (optional, compileOnly) | `io.micronaut.grpc` client/server runtime, Logback, AWS SDK core, OTel logback appender, OTel contrib AWS X-Ray | | `tracing-opentelemetry-grpc/build.gradle`, `tracing-opentelemetry/build.gradle` |
| service | Zipkin collector | HTTP sender configured under `tracing.zipkin.http` or `otel.exporter.zipkin` | `HttpClientSenderConfiguration.java` |
| service | Jaeger agent/collector | Configured under `tracing.jaeger` | `JaegerConfiguration.java` |
| service | OTLP / other OTel exporters | Selected by `otel.traces.exporter` through SDK autoconfigure; endpoints not fixed in this repo | `DefaultOpenTelemetryFactory.java` |
| config | `micronaut.application.name` | Used as `otel.service.name` and tracer name | `DefaultOpenTelemetryFactory.java` |
