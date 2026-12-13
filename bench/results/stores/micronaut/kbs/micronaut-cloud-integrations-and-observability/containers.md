---
title: Containers
summary: C4 level 2 view - the six library collections grouped by domain, with a diagram and a table of every relationship between them (confirmed or inferred) and its evidence.
order: 20
sources:
  - micronaut-aws/index.md
  - micronaut-discovery-client/architecture.md
  - micronaut-kafka/architecture.md
  - micronaut-micrometer/architecture.md
  - micronaut-tracing/architecture.md
  - micronaut-mcp/architecture.md
  - micronaut-kafka/interfaces.md
  - micronaut-tracing/interfaces.md
  - micronaut-mcp/interfaces.md
---

# Containers

Each part is a repository of libraries ("containers" here are deliverable artifact sets, not running processes). Parts are loosely coupled: the only declared inter-part dependencies are optional ones on `micronaut-micrometer` and `micronaut-kafka`.

## Parts by domain

| Domain | Part | Responsibility | Knowledge base |
|---|---|---|---|
| Cloud platform | `micronaut-aws` (v5.1.1) | Lambda handlers, API Gateway/ALB proxy, custom runtime, SDK v2 clients, Secrets Manager / Parameter Store config, Cloud Map discovery, CloudWatch Logs appender, Alexa | [micronaut-aws](../micronaut-aws/index.md) |
| Service discovery and config | `micronaut-discovery-client` (v5.2.0) | Consul and Eureka registration/discovery; Consul, Vault, Spring Cloud Config configuration | [micronaut-discovery-client](../micronaut-discovery-client/index.md) |
| Messaging | `micronaut-kafka` (v6.3.1) | `@KafkaListener`, `@KafkaClient`, Kafka Streams, health, metrics | [micronaut-kafka](../micronaut-kafka/index.md) |
| Observability | `micronaut-micrometer` (v6.1.2) | Composite `MeterRegistry`, binders, registries, observation API, `/metrics`, `/prometheus` | [micronaut-micrometer](../micronaut-micrometer/index.md) |
| Observability | `micronaut-tracing` | OpenTelemetry and OpenTracing (Brave, Jaeger) distributed tracing, `@NewSpan` | [micronaut-tracing](../micronaut-tracing/index.md) |
| AI protocol | `micronaut-mcp` (v2.2.0) | MCP server (`POST /mcp`, stdio) and MCP clients | [micronaut-mcp](../micronaut-mcp/index.md) |

## Relationship diagram

```mermaid
flowchart LR
    subgraph obs["Observability"]
        mic["micronaut-micrometer"]
        trc["micronaut-tracing"]
    end
    subgraph integ["Integrations"]
        kafka["micronaut-kafka"]
        aws["micronaut-aws"]
        disc["micronaut-discovery-client"]
        mcp["micronaut-mcp"]
    end
    kafka -->|"optional compileOnly: metrics binders"| mic
    mcp -->|"optional compileOnly: server metrics"| mic
    trc -->|"package dependency: tracing-opentelemetry-kafka"| kafka
    kafka -.->|"inferred: Brave Kafka instrumentation"| trc
    trc -.->|"inferred: X-Ray, SDK client listener"| aws
    aws -.->|"inferred: parallel discovery and config import"| disc
```

## Relationship table

| Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|
| Kafka metrics | micronaut-kafka | micronaut-micrometer | Optional `compileOnly` on `io.micronaut.micrometer:micronaut-micrometer-core`; `KafkaConsumerMetrics`/`KafkaProducerMetrics` binders when `micronaut.metrics.binders.kafka.enabled` | confirmed | [kafka › Interfaces](../micronaut-kafka/interfaces.md), [kafka › Observability](../micronaut-kafka/components/observability.md), [micrometer › Interfaces](../micronaut-micrometer/interfaces.md) |
| MCP server metrics | micronaut-mcp | micronaut-micrometer | Optional `compileOnly` on `micronaut-micrometer-core`; `MicrometerMcpServerObserver` records `mcp.server.operation.duration` | confirmed | [mcp › Interfaces](../micronaut-mcp/interfaces.md), [mcp › Server](../micronaut-mcp/components/server.md) |
| Kafka tracing | micronaut-tracing | micronaut-kafka | Package dependency on `io.micronaut.kafka:micronaut-kafka` in `tracing-opentelemetry-kafka` (`otel.instrumentation.kafka.*`) | confirmed | [tracing › Interfaces](../micronaut-tracing/interfaces.md), [tracing › OpenTelemetry](../micronaut-tracing/components/opentelemetry.md) |
| Brave Kafka tracing | micronaut-kafka | micronaut-tracing | kafka has optional `brave-instrumentation-kafka-clients` and `micronaut-tracing-core` as test runtime; wiring not read | inferred | [kafka › Observability](../micronaut-kafka/components/observability.md), [kafka › Architecture](../micronaut-kafka/architecture.md) |
| X-Ray and AWS SDK tracing | micronaut-tracing | micronaut-aws | `AwsXrayIdGeneratorFactory` and `SdkClientBuilderListener` instrument AWS SDK v2 clients; micronaut-aws exposes SDK v2 client factories and reads `_X_AMZN_TRACE_ID`. No artifact-level dependency between them | inferred | [tracing › OpenTelemetry](../micronaut-tracing/components/opentelemetry.md), [aws › Interfaces](../micronaut-aws/interfaces.md) |
| Alternative discovery / config sources | micronaut-aws | micronaut-discovery-client | Both implement Micronaut discovery and `micronaut.config.import` importers (`aws-service-discovery`, `aws-secretsmanager`, `aws-parameter-store` versus `consul://`, `vault://`, `springcloud://`); no code dependency | inferred | [aws › Architecture](../micronaut-aws/architecture.md), [discovery-client › Architecture](../micronaut-discovery-client/architecture.md) |
| CloudWatch metrics | micronaut-micrometer | AWS CloudWatch (external) | `micrometer-registry-cloudwatch` pushes metrics; independent of `micronaut-aws-cloudwatch-logging` (logs) | confirmed (external only) | [micrometer › Registries](../micronaut-micrometer/components/registries.md), [aws › Interfaces](../micronaut-aws/interfaces.md) |

No dependency exists between `micronaut-mcp` and `micronaut-tracing`; the MCP server is a normal Micronaut `@Controller`, so Micronaut filters, metrics and tracing apply to it generically ([mcp › Architecture](../micronaut-mcp/architecture.md)). That is a framework property, not a module link.

See [Integration](integration.md) for the contract view and [Flows](flows.md) for scenarios.
