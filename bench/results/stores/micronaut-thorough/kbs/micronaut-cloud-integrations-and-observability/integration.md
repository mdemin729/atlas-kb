---
title: Integration contracts
summary: The contracts between the six parts - Maven artifact dependencies, HTTP endpoints, shared Micronaut libraries - with provider, consumers, confidence, and the interfaces that could not be matched.
order: 30
sources:
  - micronaut-aws/interfaces.md
  - micronaut-discovery-client/interfaces.md
  - micronaut-kafka/interfaces.md
  - micronaut-micrometer/interfaces.md
  - micronaut-tracing/interfaces.md
  - micronaut-mcp/interfaces.md
---

# Integration contracts

The parts expose no shared topics, queues, databases or RPC services to each other. The contracts between them are Maven coordinates and the beans and configuration those artifacts bring. HTTP endpoints are provided to external callers only.

## Matched contracts between parts

| Contract | Kind | Provider | Consumers | Confidence | Notes |
|---|---|---|---|---|---|
| `io.micronaut.micrometer:micronaut-micrometer-core` | package | [micronaut-micrometer](../micronaut-micrometer/interfaces.md) | [micronaut-kafka](../micronaut-kafka/interfaces.md) (optional, metrics binders), [micronaut-mcp](../micronaut-mcp/interfaces.md) (optional, `mcp.server.operation.duration`) | confirmed | Both declare it `compileOnly`; the host application must add it. Kafka binders switch on `micronaut.metrics.binders.kafka.enabled` (default true) |
| `io.micronaut.kafka:micronaut-kafka` | package | [micronaut-kafka](../micronaut-kafka/interfaces.md) | [micronaut-tracing](../micronaut-tracing/interfaces.md) (`tracing-opentelemetry-kafka`) | confirmed | Configured with `otel.instrumentation.kafka.*` ([OpenTelemetry modules](../micronaut-tracing/components/opentelemetry.md)) |

## Endpoints provided to external callers

| Endpoint | Provider | Purpose | Page |
|---|---|---|---|
| `POST /mcp` | micronaut-mcp (`micronaut-mcp-server-java-sdk`) | MCP Streamable HTTP, path from `micronaut.mcp.server.endpoint`; Origin and `MCP-Protocol-Version` validated | [mcp › Interfaces](../micronaut-mcp/interfaces.md) |
| `POST /alexa` | micronaut-aws (`aws-alexa-httpserver`) | Alexa skill webhook with signature and timestamp verification | [aws › Interfaces](../micronaut-aws/interfaces.md) |
| `GET /metrics`, `GET /metrics/{name}` | micronaut-micrometer | Meter names and details; prefix depends on the app's `endpoints` configuration | [micrometer › Interfaces](../micronaut-micrometer/interfaces.md) |
| `GET /prometheus` | micronaut-micrometer (`registry-prometheus`) | Prometheus scrape text | [micrometer › Interfaces](../micronaut-micrometer/interfaces.md) |

No consumer of these endpoints exists inside the system; callers are external (agents, Alexa, scrapers).

## Libraries and extension points

| Contract | Provider | Used by | Confidence |
|---|---|---|---|
| `@NewSpan`, `@ContinueSpan`, `@SpanTag` (`micronaut-tracing-annotation`) | micronaut-tracing | application code; shared by OpenTelemetry and OpenTracing stacks | confirmed (single part) |
| `MeterBinder`, `MeterFilter`, `MeterRegistryConfigurer` beans | micronaut-micrometer | applications and, via binders, micronaut-kafka | confirmed |
| `PropertySourceImporter` providers `consul`, `vault`, `springcloud` | micronaut-discovery-client | `micronaut.config.import` URIs in applications | confirmed (single part) |
| `micronaut.config.import` importers for Secrets Manager and Parameter Store | micronaut-aws | applications | confirmed (single part); parallel to discovery-client, see [Containers](containers.md) |
| Kafka SPIs (`KafkaListenerExceptionHandler`, `ConsumerRecordInterceptor`, ...) | micronaut-kafka | applications | confirmed (single part) |

## Shared external packages

| Package | Parts that consume it |
|---|---|
| `io.micronaut.reactor:micronaut-reactor` | discovery-client, micrometer, tracing |
| `io.micronaut.serde:micronaut-serde-api` | aws, kafka (streams), mcp |
| `io.micronaut:micronaut-management` | micrometer, mcp (LangChain4j client); discovery-client (compileOnly) |
| `io.micronaut.validation:micronaut-validation` | discovery-client, mcp |
| `io.micronaut:micronaut-json-core` | discovery-client, mcp |
| `io.micronaut:micronaut-http-client` / `-client-core` | discovery-client, tracing, mcp |

These are provided by Micronaut core projects outside this system, so they are listed here as shared dependencies, not as relationships between parts.

## Unmatched interfaces

**Consumed, no provider in the system (external):**

- micronaut-aws: AWS services (Lambda, Lambda Runtime API, Secrets Manager, Parameter Store, Cloud Map, CloudWatch Logs, S3, DynamoDB, SQS, SNS, SES, API Gateway Management API); `com.amazon.alexa:ask-sdk`, `aws-lambda-java-events`, `software.amazon.awssdk:bom`, `micronaut-http-server`, `micronaut-servlet-core`.
- micronaut-discovery-client: services `consul`, `eureka`, `vault`, `spring-cloud-config-server`; `micronaut-discovery-core`, `micronaut-http-client-core`, `micronaut-retry`.
- micronaut-kafka: `Kafka cluster`, `kafka-clients`, `kafka-streams`, `jackson-core`, `brave-instrumentation-kafka-clients`.
- micronaut-micrometer: `micrometer-core`, `micrometer-observation`, `micrometer-tracing`, `micrometer-registry-prometheus`, `datasource-micrometer`; monitoring backends.
- micronaut-tracing: OpenTelemetry, Brave, OpenTracing and Jaeger libraries, `micronaut-jdbc`, `micronaut-r2dbc-core`; services Zipkin and Jaeger.
- micronaut-mcp: `mcp-core`, `langchain4j-mcp`, JSON Schema packages; remote MCP servers.

**Provided, no consumer in the system:**

- All `io.micronaut.aws:*` artifacts and `POST /alexa`.
- `io.micronaut.discovery:micronaut-discovery-client` and its BOM.
- `io.micronaut.kafka:micronaut-kafka-streams` (note: the tracing KB lists only `micronaut-kafka`).
- All `io.micronaut.mcp:*` artifacts and `POST /mcp`.
- All `io.micronaut.micrometer:*` artifacts other than `-core`, plus `GET /metrics`, `GET /metrics/{name}`, `GET /prometheus`.
- All `io.micronaut.tracing:*` artifacts.

**Possible but unmatched by name:** micronaut-micrometer's `micrometer-observation` and `micrometer-tracing` bridge and micronaut-tracing's OpenTelemetry stack both deal with tracing; the sources do not say whether they are used together. micronaut-kafka's optional Brave Kafka instrumentation and micronaut-tracing's Brave modules also share a technology, but no explicit link is documented.
