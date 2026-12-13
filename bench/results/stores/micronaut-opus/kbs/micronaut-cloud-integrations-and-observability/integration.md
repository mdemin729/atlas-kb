---
title: Integration
summary: The contracts between the six libraries - shared Maven packages, in-process bean and listener contracts, Kafka record headers, config-import schemes, endpoints - plus the list of interfaces with no match.
order: 30
sources:
  - micronaut-aws/interfaces.md
  - micronaut-aws/components/aws-sdk.md
  - micronaut-aws/components/distributed-configuration.md
  - micronaut-discovery-client/interfaces.md
  - micronaut-kafka/interfaces.md
  - micronaut-kafka/components/configuration-and-observability.md
  - micronaut-micrometer/interfaces.md
  - micronaut-micrometer/components/registries.md
  - micronaut-micrometer/components/observation.md
  - micronaut-tracing/interfaces.md
  - micronaut-tracing/components/opentelemetry-core.md
  - micronaut-tracing/components/opentelemetry-kafka.md
  - micronaut-tracing/components/opentelemetry-instrumentation.md
  - micronaut-mcp/interfaces.md
  - micronaut-mcp/components/server.md
---

# Integration

All six parts are libraries linked into one JVM, so there are no network APIs, message queues or shared databases between them. The contracts are:

1. **Maven packages** that one part publishes and another declares as a dependency;
2. **in-process bean contracts**, where one part creates a bean and another part injects it or wraps it;
3. **conventions on shared runtime objects** (Kafka record headers, configuration namespaces, management endpoints).

Relationship ids (R1–R11) refer to the table in [Containers](containers.md#relationships).

## Shared libraries (Maven packages)

| Package | Provider | Consumer(s) | Scope at consumer | Used for | Confidence |
|---|---|---|---|---|---|
| `io.micronaut.discovery:micronaut-discovery-client` | micronaut-discovery-client ([Interfaces](../micronaut-discovery-client/interfaces.md)) | micronaut-aws: `aws-distributed-configuration`, `aws-service-discovery` ([Interfaces](../micronaut-aws/interfaces.md#libraries)) | runtime | `ConfigurationClient` / `DiscoveryClient` APIs (listed together with `io.micronaut:micronaut-discovery-core`). Which classes come from which of the two artifacts is not determined | confirmed (R1) |
| `io.micronaut.micrometer:micronaut-micrometer-core` | micronaut-micrometer ([Interfaces](../micronaut-micrometer/interfaces.md)) | micronaut-kafka: `kafka`, `kafka-streams` ([Interfaces](../micronaut-kafka/interfaces.md)) | optional (`compileOnly`) | `@RequiresMetrics`, `MeterRegistry`, Kafka metrics reporters | confirmed (R2) |
| `io.micronaut.micrometer:micronaut-micrometer-registry-prometheus` | micronaut-micrometer | micronaut-kafka: `kafka` | optional (`compileOnly`) | Prometheus naming helpers (`PrometheusRegistryUtils`) | confirmed (R3) |
| `io.micronaut.aws:micronaut-aws-sdk-v2` | micronaut-aws ([Interfaces](../micronaut-aws/interfaces.md)) | micronaut-micrometer: `micrometer-registry-cloudwatch` ([Registries](../micronaut-micrometer/components/registries.md#cloudwatch)) | runtime | `AwsClientFactory` base class, credential and region chains, `SdkAsyncHttpClient` | confirmed (R4) |
| `io.micronaut.aws:micronaut-aws-ua` | micronaut-aws | micronaut-micrometer: `micrometer-registry-cloudwatch` | runtime | `UserAgentProvider` suffix on SDK clients | confirmed (R5) |
| `io.micronaut.kafka:micronaut-kafka` | micronaut-kafka ([Interfaces](../micronaut-kafka/interfaces.md)) | micronaut-tracing: `tracing-opentelemetry-kafka` ([Interfaces](../micronaut-tracing/interfaces.md)) | runtime | Kafka client beans to wrap | confirmed (R6) |

## In-process bean contracts

These contracts are not visible in the Maven dependency lists. One part produces or decorates a bean type that another part also produces or consumes.

| Bean / hook | Produced by | Consumed or decorated by | How | Confidence |
|---|---|---|---|---|
| `MeterRegistry` (primary `CompositeMeterRegistry`) | micronaut-micrometer `micrometer-core` `MeterRegistryFactory` ([Core](../micronaut-micrometer/components/core.md)) | micronaut-kafka metrics reporters (R2). micronaut-mcp `MicrometerMcpServerObserver` (R11) | Injection. Both consumers activate only when a `MeterRegistry` bean exists | R2 confirmed, R11 inferred |
| Kafka `Producer` / `Consumer` beans | micronaut-kafka `DefaultProducerFactory` / `DefaultConsumerFactory`, always via `beanContext.createBean` ([Configuration and observability](../micronaut-kafka/components/configuration-and-observability.md#tracing-brave)) | micronaut-tracing `KafkaTelemetryProducerTracingInstrumentation` / `KafkaTelemetryConsumerTracingInstrumentation` ([Kafka instrumentation](../micronaut-tracing/components/opentelemetry-kafka.md)) | `BeanCreatedEventListener` replaces each bean with `MicronautOtelKafkaProducer` / `MicronautOtelKafkaConsumer`. Off with `otel.instrumentation.kafka.wrapper=false` | confirmed (R6) |
| Kafka client config `metric.reporters` | micronaut-kafka `AbstractKafkaMetrics` | Kafka client instantiates `ConsumerKafkaMetricsReporter` / `ProducerKafkaMetricsReporter` / `KafkaStreamsMetricsReporter`, which write to the `MeterRegistry` | Property injection, skipped if `metric.reporters` is already set | confirmed (R2) |
| Brave `Tracing` bean | micronaut-tracing `tracing-brave` ([OpenTracing stack](../micronaut-tracing/components/opentracing-stack.md)) | micronaut-kafka `BraveKafkaTracingFactory` → `KafkaTracing` | Injection, then a `BeanCreatedEventListener` wraps `Consumer` / `Producer` | inferred (R10) |
| `SdkClientBuilder` beans | micronaut-aws `AwsClientFactory` subclasses expose builders as `@Singleton` beans ([AWS SDK integration](../micronaut-aws/components/aws-sdk.md)) | micronaut-tracing `xray/SdkClientBuilderListener` adds the `AwsSdkTelemetry` execution interceptor ([OpenTelemetry core](../micronaut-tracing/components/opentelemetry-core.md#aws-integration)) | `BeanCreatedEventListener`. Needs `opentelemetry-aws-sdk-2.2` and `sdk-core` on the classpath | inferred (R9) |
| `DataSource` beans (owned by `micronaut-sql`, outside this system) | — | micronaut-micrometer `DataSourceBeanCreatedEventListener` (order `HIGHEST_PRECEDENCE + 1`) and micronaut-tracing `DataSourceBeanCreatedEventListener` (order `HIGHEST_PRECEDENCE + 100`) | Both wrap every `DataSource`. The micrometer KB says its order was chosen relative to a tracing listener at `HIGHEST_PRECEDENCE`, which does not match the order the tracing KB documents | confirmed (R7), discrepancy noted |
| `io.micrometer.tracing.Tracer`, `Propagator` | not established within this system | micronaut-micrometer `DefaultTracingObservationHandler`, `PropagatingSender/ReceiverTracingObservationHandler`, `TracingAwareMeterObservationHandler` ([Observation](../micronaut-micrometer/components/observation.md)) | Injection. Without a `Tracer`, observations become timers only | inferred (R8). Provider unknown |

## Kafka record headers

micronaut-kafka defines **no topic names**: every topic, including DLQ and retry topics, comes from application annotations or configuration ([micronaut-kafka › Interfaces](../micronaut-kafka/interfaces.md)). Two parts write headers onto the same records:

| Header(s) | Written by | Read by | Evidence |
|---|---|---|---|
| Trace context from the global OTel `TextMapPropagator` (format set by the propagator configuration) | micronaut-tracing `KafkaTelemetry.buildAndInjectSpan` on send | micronaut-tracing consumer wrapper / `TracingConsumerInterceptor` (parent extraction). Downstream services | [Kafka instrumentation](../micronaut-tracing/components/opentelemetry-kafka.md) |
| All record headers (default `captured-headers` = `*`) | application, micronaut-kafka | micronaut-tracing copies them to span attributes (optional prefix `messaging.header.`) | same |
| `micronaut-kafka-exception-class`, `micronaut-kafka-exception-message`, `micronaut-kafka-original-topic`, `micronaut-kafka-original-partition`, `micronaut-kafka-original-offset` | micronaut-kafka, on DLQ / retry-topic publish | application consumers of the DLQ / retry topic | [micronaut-kafka › Interfaces](../micronaut-kafka/interfaces.md) |
| `micronaut-kafka-retry-attempt`, `micronaut-kafka-retry-due-timestamp` | micronaut-kafka (`RETRY_TOPIC_ON_ERROR`) | micronaut-kafka retry-topic consumers | same |

Because micronaut-tracing's default `captured-headers=*` copies every header, the micronaut-kafka failure headers also become span attributes on traced records. This follows from the two documented behaviours and is not stated by either source.

## Configuration contracts

| Contract | Owner | Other parts involved | Evidence |
|---|---|---|---|
| `micronaut.metrics.binders.kafka.enabled`, `.metric-name-style`, `.streams.enabled` | micronaut-kafka reads them | Lives in micronaut-micrometer's `micronaut.metrics.binders.<name>` namespace and depends on its `micronaut.metrics.enabled` / `@RequiresMetrics` | [micronaut-kafka › Configuration and observability](../micronaut-kafka/components/configuration-and-observability.md#configuration-tree), [micronaut-micrometer › Configuration](../micronaut-micrometer/configuration.md) |
| `micronaut.config.import` provider ids `consul://`, `vault://`, `springcloud://` | micronaut-discovery-client | — (parallel mechanism to the AWS ids) | [micronaut-discovery-client › Distributed configuration](../micronaut-discovery-client/components/distributed-configuration.md) |
| `micronaut.config.import` provider ids `parameterstore`, `aws-secretsmanager` | micronaut-aws | — | [micronaut-aws › Distributed configuration](../micronaut-aws/components/distributed-configuration.md) |
| `micronaut.metrics.export.cloudwatch.*` plus `aws.*` credentials / region | micronaut-micrometer (registry), micronaut-aws (chains) | R4 | [micronaut-micrometer › Registries](../micronaut-micrometer/components/registries.md#cloudwatch) |
| `otel.instrumentation.kafka.*` | micronaut-tracing | applies to micronaut-kafka clients (R6) | [Kafka instrumentation](../micronaut-tracing/components/opentelemetry-kafka.md#configuration) |

## Endpoints and indicators added to the host application

None of these has a consumer inside the system. Their consumers are operators, scrapers and MCP hosts.

| Interface | Provider | Notes |
|---|---|---|
| `GET /metrics`, `GET /metrics/{name}` | micronaut-micrometer `micrometer-core` | Management endpoint `metrics`. Shows meters from every part that writes to the `MeterRegistry` (Kafka, MCP) |
| `GET /prometheus` | micronaut-micrometer `micrometer-registry-prometheus` | Text exposition |
| `POST /mcp` | micronaut-mcp `micronaut-mcp-server-java-sdk` | Path from `micronaut.mcp.server.endpoint` |
| `POST /alexa` | micronaut-aws `aws-alexa-httpserver` | Path from `alexa.endpoint.path` |
| Health indicators `consul`, `eureka` | micronaut-discovery-client | Need `micronaut-management` |
| Health indicators `kafka`, `kafkaStreams` | micronaut-kafka | Need `micronaut-management` |
| Health indicator `mcp` | micronaut-mcp `micronaut-mcp-client-langchain4j` | Need `micronaut-management` |
| Metric names `http.server.requests`, `http.client.requests`, `method.timed`, `method.counted`, `method.observed`, `jdbc.connections.*` | micronaut-micrometer | [Interfaces](../micronaut-micrometer/interfaces.md) |
| Metric `mcp.server.operation.duration` | micronaut-mcp | Recorded into whatever `MeterRegistry` exists (R11) |

## Shared data stores

None. No two parts read or write the same database, KV store or topic by contract. Each part's external stores (Consul KV, Vault, Parameter Store and Secrets Manager under `/config/`, Kafka topics) belong to the application that configures them. See [Cross-cutting concerns](cross-cutting.md#configuration).

## Shared external platform libraries

These Micronaut and third-party libraries are used by more than one part. They are outside this system and have no knowledge base here.

| Package | Used by |
|---|---|
| `io.micronaut:micronaut-management` | discovery-client, kafka, micrometer, mcp (all optional / `compileOnly`) |
| `io.micronaut:micronaut-http-client-core` / `micronaut-http-client` | aws, discovery-client, mcp, tracing |
| `io.micronaut:micronaut-http-server` / `-netty` | aws, mcp, micrometer |
| `io.micronaut:micronaut-json-core` | aws, discovery-client, kafka, mcp |
| `io.micronaut.serde:micronaut-serde-api` / `-jackson` | aws, discovery-client, kafka, mcp |
| `io.micronaut:micronaut-jackson-databind` | aws, discovery-client |
| `io.micronaut:micronaut-discovery-core` | aws, discovery-client |
| `io.micronaut.reactor:micronaut-reactor`, `io.projectreactor:reactor-core` | aws, discovery-client, kafka, micrometer, tracing, mcp |
| `io.micronaut.validation:micronaut-validation` | aws, discovery-client, mcp |
| `io.micronaut:micronaut-retry` | discovery-client, micrometer |
| `io.micronaut:micronaut-core-reactive` | micrometer, tracing, mcp |
| `io.micronaut.sql:micronaut-jdbc` | micrometer, tracing |
| `io.micrometer:micrometer-core` | micrometer, mcp |
| `ch.qos.logback:logback-classic` | aws, micrometer |

## Unmatched interfaces

### Consumed inside the system, provided by no part

Most of these are external services or third-party libraries, as expected for a set of integration libraries. Grouped by consumer:

| Consumer | Unmatched consumed interfaces | Interpretation |
|---|---|---|
| micronaut-aws | Lambda Runtime API (`GET /2018-06-01/runtime/invocation/next`, `POST .../{requestId}/response`, `POST .../{requestId}/error`, `POST /2018-06-01/runtime/init/error`), services `AWS Secrets Manager`, `AWS Systems Manager Parameter Store`, `AWS Cloud Map`, `Amazon CloudWatch Logs`, `AWS Lambda`, `169.254.169.254`, `s3.amazonaws.com`, datastore `/config/`, AWS SDK v1/v2, Lambda Java libraries, Alexa SDK, Logback packages, and Micronaut platform packages (`micronaut-function`, `micronaut-function-client`, `micronaut-servlet-core`, `micronaut-security`, `micronaut-test-junit5`, ...) | External AWS services and platform libraries |
| micronaut-discovery-client | Consul `/v1/...`, Eureka `/eureka/...`, Vault `/v1/{backend}/...`, Spring Cloud Config `/{applicationName}/{profiles}[/{label}]` endpoints, services `consul`, `eureka`, `vault`, `springcloudconfig`, Micronaut platform packages | External servers |
| micronaut-kafka | service `kafka`, `kafka-clients`, `kafka-streams`, `jackson-core`, `lz4-java`, `snappy-java`, `io.zipkin.brave:brave-instrumentation-kafka-clients`, `micronaut-messaging`, `micronaut-management` | External broker and libraries. The Brave instrumentation library is third-party. The Brave `Tracing` bean it needs is matched only by inference (R10) |
| micronaut-micrometer | 19 `io.micrometer:micrometer-registry-*` libraries, `micrometer-core`, `micrometer-observation`, `micrometer-tracing`, `com.newrelic.telemetry:micrometer-registry-new-relic`, `prometheus-metrics-exporter-pushgateway`, `datasource-micrometer`, `grpc-api`, `r2dbc-pool`, `HdrHistogram`, `protobuf-java`, `logback-classic`, service `metadata.google.internal`, Micronaut platform packages (`micronaut-jdbc`, `micronaut-jdbc-hikari`, `micronaut-cache-core`, `micronaut-http-server-netty`, ...) | External libraries and backends. `io.micrometer:micrometer-tracing` beans have no established provider in this system (R8) |
| micronaut-tracing | `POST /api/v2/spans`, service `zipkin`, OpenTelemetry API/SDK/instrumentation libraries, `opentelemetry-aws-sdk-2.2`, `opentelemetry-aws-xray`, `software.amazon.awssdk:sdk-core`, OpenTracing, Jaeger, Brave and Zipkin reporter libraries, `gson`, `okio`, `libthrift`, Micronaut gRPC / R2DBC / SQL / Data packages | External backends and libraries. `software.amazon.awssdk:sdk-core` is the AWS SDK itself, not a micronaut-aws artifact. The link to micronaut-aws builder beans is inferred (R9) |
| micronaut-mcp | `io.modelcontextprotocol.sdk:mcp-core`, `dev.langchain4j:langchain4j-mcp`, `jackson-bom`, `io.micrometer:micrometer-core`, `reactor-core`, Micronaut JSON Schema / Serde / HTTP / management packages, remote MCP servers | External SDKs. The `MeterRegistry` link to micronaut-micrometer is inferred (R11) |

### Provided by a part, consumed by no other part

| Provider | Unconsumed interfaces | Note |
|---|---|---|
| micronaut-aws | `POST /alexa`, config-import ids `aws-secretsmanager` and `parameterstore`, and the artifacts `micronaut-aws-alexa`, `-alexa-httpserver`, `-apigateway`, `-cloudwatch-logging`, `-common`, `-distributed-configuration`, `-lambda-events-serde`, `-parameter-store`, `-sdk-v1`, `-secretsmanager`, `-service-discovery`, `micronaut-function-aws`, `-function-aws-alexa`, `-function-aws-api-proxy`, `-function-aws-api-proxy-test`, `-function-aws-custom-runtime`, `-function-aws-test`, `-function-client-aws`, `-function-client-aws-v2` | Consumed by end-user applications. `micronaut-aws-sdk-v2` is also used inside the system through its builder beans (R9, inferred) |
| micronaut-discovery-client | config-import schemes `consul://`, `springcloud://`, `vault://` | Consumed by applications via `micronaut.config.import` |
| micronaut-kafka | `io.micronaut.kafka:micronaut-kafka-streams`, the `KafkaConsumerProcessingObserver` SPI | No observability part implements the observer SPI |
| micronaut-micrometer | `GET /metrics`, `GET /metrics/{name}`, `GET /prometheus`, metric names `http.client.requests`, `http.server.requests`, `micronaut-micrometer-annotation`, the observation modules, and 20 registry artifacts other than the Prometheus one | Consumed by applications and operators |
| micronaut-tracing | all 16 `io.micronaut.tracing:micronaut-tracing-*` artifacts | Consumed by applications. `micronaut-tracing-brave` is the likely provider for R10 (inferred) |
| micronaut-mcp | `POST /mcp`, metric `mcp.server.operation.duration`, all `io.micronaut.mcp:*` artifacts | Consumed by MCP hosts, operators and applications |
