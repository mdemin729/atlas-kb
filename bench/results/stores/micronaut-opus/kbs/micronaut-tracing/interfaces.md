---
title: Interfaces
summary: What micronaut-tracing provides (the io.micronaut.tracing Maven artifacts, annotations, extension beans, HTTP filters) and consumes (Micronaut, OpenTelemetry, OpenTracing, Brave, Jaeger libraries, the Zipkin span API).
order: 15
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - tracing-opentelemetry/build.gradle
  - tracing-opentelemetry-http/build.gradle
  - tracing-opentelemetry-kafka/build.gradle
  - tracing-opentelemetry-jdbc/build.gradle
  - tracing-opentelemetry-r2dbc/build.gradle
  - tracing-opentelemetry-ucp/build.gradle
  - tracing-opentelemetry-grpc/build.gradle
  - tracing-opentelemetry-zipkin-exporter/build.gradle
  - tracing-opentracing/build.gradle
  - tracing-jaeger/build.gradle
  - tracing-brave/build.gradle
  - tracing-brave-http/build.gradle
  - tracing-zipkin-http-client/build.gradle
  - tracing-zipkin-http-client/src/main/java/io/micronaut/tracing/zipkin/http/client/HttpClientSender.java
  - tracing-zipkin-http-client/src/main/java/io/micronaut/tracing/zipkin/http/client/ZipkinServiceInstanceList.java
provides:
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-bom"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-annotation"
  - kind: package
    name: "io.micronaut.tracing:micronaut-tracing-core"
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
  - kind: http-endpoint
    name: "POST /api/v2/spans"
    note: Zipkin v2 span ingestion, called by HttpClientSender
  - kind: service
    name: "zipkin"
    note: Micronaut service ID resolved through LoadBalancerResolver, default http://localhost:9411
  - kind: package
    name: "io.micronaut:micronaut-context"
  - kind: package
    name: "io.micronaut:micronaut-core-processor"
  - kind: package
    name: "io.micronaut:micronaut-core-reactive"
  - kind: package
    name: "io.micronaut:micronaut-http-client"
  - kind: package
    name: "io.micronaut:micronaut-router"
  - kind: package
    name: "io.micronaut.reactor:micronaut-reactor"
  - kind: package
    name: "io.micronaut.kafka:micronaut-kafka"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc"
  - kind: package
    name: "io.micronaut.sql:micronaut-jdbc-ucp"
  - kind: package
    name: "io.micronaut.data:micronaut-data-jdbc"
  - kind: package
    name: "io.micronaut.r2dbc:micronaut-r2dbc-core"
  - kind: package
    name: "io.micronaut.grpc:micronaut-grpc-client-runtime"
    note: compileOnly, optional at run time
  - kind: package
    name: "io.micronaut.grpc:micronaut-grpc-server-runtime"
    note: compileOnly, optional at run time
  - kind: package
    name: "io.opentelemetry:opentelemetry-api"
  - kind: package
    name: "io.opentelemetry:opentelemetry-api-incubator"
  - kind: package
    name: "io.opentelemetry:opentelemetry-sdk-extension-autoconfigure"
  - kind: package
    name: "io.opentelemetry:opentelemetry-exporter-zipkin"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-instrumentation-api"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-instrumentation-api-incubator"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-instrumentation-annotations"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-grpc-1.6"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-jdbc"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-r2dbc-1.0"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-oracle-ucp-11.2"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-kafka-clients-common"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-logback-appender-1.0"
    note: compileOnly, optional
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-aws-sdk-2.2"
    note: compileOnly, optional
  - kind: package
    name: "io.opentelemetry.contrib:opentelemetry-aws-xray"
    note: compileOnly, optional
  - kind: package
    name: "io.opentelemetry.semconv:opentelemetry-semconv"
  - kind: package
    name: "software.amazon.awssdk:sdk-core"
    note: compileOnly, optional
  - kind: package
    name: "io.opentracing:opentracing-api"
  - kind: package
    name: "io.opentracing:opentracing-util"
  - kind: package
    name: "io.jaegertracing:jaeger-thrift"
  - kind: package
    name: "org.apache.thrift:libthrift"
  - kind: package
    name: "io.zipkin.reporter2:zipkin-reporter"
  - kind: package
    name: "io.zipkin.reporter2:zipkin-reporter-brave"
  - kind: package
    name: "io.opentracing.brave:brave-opentracing"
  - kind: package
    name: "io.zipkin.brave:brave-instrumentation-http"
  - kind: package
    name: "com.google.code.gson:gson"
  - kind: package
    name: "com.squareup.okio:okio"
---

# Interfaces

`micronaut-tracing` is a library. It exposes no network endpoints of its own. What crosses its boundary is (a) the Maven artifacts and the Java APIs inside them, (b) the hooks it installs into the host application (HTTP filters, gRPC interceptors, wrapped clients), and (c) the libraries and telemetry back ends it calls.

## Provides

### Published artifacts

Group `io.micronaut.tracing` (`gradle.properties`), version `8.3.0` at this commit. The names come from `useStandardizedProjectNames = true` in `settings.gradle`.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.tracing:micronaut-tracing-bom` | BOM for all modules below, plus managed OpenTelemetry/Brave/Zipkin versions | `tracing-bom/build.gradle` |
| package | `io.micronaut.tracing:micronaut-tracing-annotation` | `@NewSpan`, `@ContinueSpan`, `@SpanTag` | `tracing-annotation/src/main/java/io/micronaut/tracing/annotation/` |
| package | `io.micronaut.tracing:micronaut-tracing-core` | `TracingExclusionsConfiguration` (`tracing.exclusions`) | `tracing-core/src/main/java/io/micronaut/tracing/opentracing/instrument/http/TracingExclusionsConfiguration.java` |
| package | `io.micronaut.tracing:micronaut-tracing-zipkin-http-client` | `HttpClientSender` (Zipkin `Sender`), `HttpClientSenderConfiguration`, `ZipkinServiceInstanceList` | `tracing-zipkin-http-client/src/main/java/io/micronaut/tracing/zipkin/http/client/` |
| package | `io.micronaut.tracing:micronaut-tracing-opentelemetry` | `OpenTelemetry` + `Tracer` beans, interceptors, `OpenTelemetryBuilderCustomizer`, `ResourceProvider`, X-Ray, Logback appender | `tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/` |
| package | `io.micronaut.tracing:micronaut-tracing-opentelemetry-annotation` | Annotation-processor mappers for `@WithSpan` / `@SpanAttribute` | `tracing-opentelemetry-annotation/src/main/resources/META-INF/services/` |
| package | `io.micronaut.tracing:micronaut-tracing-opentelemetry-grpc` | `ServerInterceptor` / `ClientInterceptor` beans | `tracing-opentelemetry-grpc/src/main/java/io/micronaut/tracing/opentelemetry/instrument/grpc/` |
| package | `io.micronaut.tracing:micronaut-tracing-opentelemetry-http` | `OpenTelemetryServerFilter`, `OpenTelemetryClientFilter` | `tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/` |
| package | `io.micronaut.tracing:micronaut-tracing-opentelemetry-jdbc` | `DataSource` wrapping | `tracing-opentelemetry-jdbc/src/main/java/io/micronaut/tracing/opentelemetry/instrument/jdbc/` |
| package | `io.micronaut.tracing:micronaut-tracing-opentelemetry-kafka` | Kafka producer/consumer tracing, `TracingProducerInterceptor`, `TracingConsumerInterceptor`, filter SPIs | `tracing-opentelemetry-kafka/src/main/java/io/micronaut/tracing/opentelemetry/instrument/kafka/` |
| package | `io.micronaut.tracing:micronaut-tracing-opentelemetry-r2dbc` | R2DBC `ConnectionFactory` wrapping | `tracing-opentelemetry-r2dbc/src/main/java/io/micronaut/tracing/opentelemetry/instrument/r2dbc/` |
| package | `io.micronaut.tracing:micronaut-tracing-opentelemetry-ucp` | Oracle UCP pool metrics | `tracing-opentelemetry-ucp/src/main/java/io/micronaut/tracing/opentelemetry/instrument/ucp/` |
| package | `io.micronaut.tracing:micronaut-tracing-opentelemetry-zipkin-exporter` | `SpanProcessor` exporting to Zipkin over Micronaut `HttpClient` | `tracing-opentelemetry-zipkin-exporter/src/main/java/io/micronaut/tracing/opentelemetry/exporter/zipkin/` |
| package | `io.micronaut.tracing:micronaut-tracing-opentracing` | OpenTracing HTTP filters, `@NewSpan` / `@ContinueSpan` interceptors, no-op `Tracer` | `tracing-opentracing/src/main/java/io/micronaut/tracing/opentracing/` |
| package | `io.micronaut.tracing:micronaut-tracing-jaeger` | Jaeger `Tracer` factory | `tracing-jaeger/src/main/java/io/micronaut/tracing/jaeger/` |
| package | `io.micronaut.tracing:micronaut-tracing-brave` | Brave `Tracing`, `BraveTracer`, `AsyncReporter` | `tracing-brave/src/main/java/io/micronaut/tracing/brave/` |
| package | `io.micronaut.tracing:micronaut-tracing-brave-http` | Brave HTTP server/client filters | `tracing-brave-http/src/main/java/io/micronaut/tracing/brave/http/` |

### Java extension points (in-process API)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other | `@NewSpan` / `@ContinueSpan` / `@SpanTag` | AOP bindings used by both stacks | `tracing-annotation/src/main/java/io/micronaut/tracing/annotation/NewSpan.java` |
| other | `OpenTelemetryBuilderCustomizer` | Bean hook to customise `AutoConfiguredOpenTelemetrySdkBuilder` | `tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/OpenTelemetryBuilderCustomizer.java` |
| other | `ResourceProvider` | Bean that contributes an OTel `Resource` | `tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/ResourceProvider.java` |
| other | `OpenTelemetryReactorPropagation` | Read OTel context from Reactor `ContextView` (`@Experimental`) | `tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/utils/OpenTelemetryReactorPropagation.java` |
| other | `KafkaTelemetryProducerTracingFilter` / `KafkaTelemetryConsumerTracingFilter` | Bean SPIs to skip records from tracing | `tracing-opentelemetry-kafka/src/main/java/io/micronaut/tracing/opentelemetry/instrument/kafka/` |
| other | `TracingProducerInterceptor` / `TracingConsumerInterceptor` | Kafka `interceptor.classes` implementations | same package |
| other | HTTP server/client filters | Installed into the host app at `${tracing.http.server.path:/**}` / `${tracing.http.client.path:/**}`; they read and write trace-propagation headers | `tracing-opentelemetry-http/src/main/java/io/micronaut/tracing/opentelemetry/instrument/http/AbstractOpenTelemetryFilter.java` |
| other | Configuration properties | `micronaut.otel.*`, `otel.*`, `tracing.*`; see [Configuration](configuration.md) | multiple `@ConfigurationProperties` classes |

No HTTP endpoints, topics, scheduled jobs or CLI commands are provided.

## Consumes

### Remote systems

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /api/v2/spans` | Zipkin v2 span ingestion. Default path of `HttpClientSender`; `check()` also POSTs an empty list | `tracing-zipkin-http-client/src/main/java/io/micronaut/tracing/zipkin/http/client/HttpClientSender.java:255` |
| service | `zipkin` | Micronaut service ID backed by configured `url`/`urls`, default `http://localhost:9411` | `tracing-zipkin-http-client/src/main/java/io/micronaut/tracing/zipkin/http/client/ZipkinServiceInstanceList.java:37` |
| other | Jaeger agent/collector | Address configured by `JAEGER_*` env vars or `tracing.jaeger.sender.*`; no host is hard-coded here | `tracing-jaeger/src/main/java/io/micronaut/tracing/jaeger/JaegerConfiguration.java` |
| other | OTLP or other OTel exporter targets | Chosen by the application via `otel.traces.exporter` and related properties; not hard-coded | `tracing-opentelemetry/src/main/java/io/micronaut/tracing/opentelemetry/DefaultOpenTelemetryFactory.java` |
| other | Kafka topics | Whatever topics the host application uses. Trace context goes into record headers; no topic names are defined here | `tracing-opentelemetry-kafka/src/main/java/io/micronaut/tracing/opentelemetry/instrument/kafka/KafkaTelemetry.java` |

### Libraries (runtime `api`/`implementation` dependencies)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut:micronaut-context`, `micronaut-core-processor`, `micronaut-core-reactive` | DI, AOP, propagation | `tracing-opentelemetry/build.gradle` |
| package | `io.micronaut:micronaut-http-client` | Filters and Zipkin sender | `tracing-core/build.gradle`, `tracing-zipkin-http-client/build.gradle` |
| package | `io.micronaut:micronaut-router` | Server route attributes | `tracing-opentelemetry-http/build.gradle` |
| package | `io.micronaut.reactor:micronaut-reactor` | Reactor integration | `tracing-opentracing/build.gradle`, `tracing-brave/build.gradle` |
| package | `io.micronaut.kafka:micronaut-kafka` | Kafka client beans | `tracing-opentelemetry-kafka/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc`, `io.micronaut.data:micronaut-data-jdbc` | `DataSourceResolver` | `tracing-opentelemetry-jdbc/build.gradle` |
| package | `io.micronaut.sql:micronaut-jdbc-ucp` | `OracleUcpConfiguration` | `tracing-opentelemetry-ucp/build.gradle` |
| package | `io.micronaut.r2dbc:micronaut-r2dbc-core` | `R2dbcConnectionFactoryBean` replaced | `tracing-opentelemetry-r2dbc/build.gradle` |
| package | `io.micronaut.grpc:micronaut-grpc-client-runtime`, `micronaut-grpc-server-runtime` | `compileOnly`, so optional | `tracing-opentelemetry-grpc/build.gradle` |
| package | `io.opentelemetry:opentelemetry-api`, `opentelemetry-api-incubator`, `opentelemetry-sdk-extension-autoconfigure` | OTel API + SDK (BOM 1.64.0) | `tracing-opentelemetry/build.gradle`, `gradle/libs.versions.toml` |
| package | `io.opentelemetry:opentelemetry-exporter-zipkin` | Zipkin span exporter (OkHttp sender excluded) | `tracing-opentelemetry-zipkin-exporter/build.gradle` |
| package | `io.opentelemetry.instrumentation:opentelemetry-instrumentation-api`, `-api-incubator`, `-annotations` | Instrumenter framework (BOM 2.30.0) | `tracing-opentelemetry/build.gradle` |
| package | `io.opentelemetry.instrumentation:opentelemetry-grpc-1.6` | gRPC telemetry | `tracing-opentelemetry-grpc/build.gradle` |
| package | `io.opentelemetry.instrumentation:opentelemetry-jdbc` | JDBC telemetry | `tracing-opentelemetry-jdbc/build.gradle` |
| package | `io.opentelemetry.instrumentation:opentelemetry-r2dbc-1.0` | R2DBC telemetry | `tracing-opentelemetry-r2dbc/build.gradle` |
| package | `io.opentelemetry.instrumentation:opentelemetry-oracle-ucp-11.2` | UCP metrics | `tracing-opentelemetry-ucp/build.gradle` |
| package | `io.opentelemetry.instrumentation:opentelemetry-kafka-clients-common` | Kafka internals, pinned `2.13.3-alpha` | `tracing-opentelemetry-kafka/build.gradle` |
| package | `io.opentelemetry.semconv:opentelemetry-semconv` | Semantic conventions | `tracing-opentelemetry-jdbc/build.gradle` |
| package | `io.opentelemetry.instrumentation:opentelemetry-logback-appender-1.0` | Optional (`compileOnly`) | `tracing-opentelemetry/build.gradle` |
| package | `io.opentelemetry.instrumentation:opentelemetry-aws-sdk-2.2`, `software.amazon.awssdk:sdk-core` | Optional AWS SDK tracing | `tracing-opentelemetry/build.gradle` |
| package | `io.opentelemetry.contrib:opentelemetry-aws-xray` | Optional X-Ray ID generator | `tracing-opentelemetry/build.gradle` |
| package | `io.opentracing:opentracing-api`, `opentracing-util` | OpenTracing 0.33.0 | `tracing-opentracing/build.gradle` |
| package | `io.jaegertracing:jaeger-thrift`, `org.apache.thrift:libthrift`, `com.google.code.gson:gson`, `com.squareup.okio:okio` | Jaeger client plus security-pinned transitives | `tracing-jaeger/build.gradle` |
| package | `io.zipkin.reporter2:zipkin-reporter`, `zipkin-reporter-brave` | Zipkin reporter API | `tracing-brave/build.gradle`, `tracing-zipkin-http-client/build.gradle` |
| package | `io.opentracing.brave:brave-opentracing` | Brave to OpenTracing bridge | `tracing-brave/build.gradle` |
| package | `io.zipkin.brave:brave-instrumentation-http` | Brave HTTP handlers | `tracing-brave-http/build.gradle` |

### Required configuration and secrets

Nothing is mandatory. All features have defaults or switch themselves off. Commonly set names: `micronaut.application.name`, `otel.traces.exporter`, `otel.exporter.zipkin.url`, `tracing.zipkin.enabled`, `tracing.zipkin.http.url`, `tracing.jaeger.enabled`. No secrets are read directly. See [Configuration](configuration.md).
