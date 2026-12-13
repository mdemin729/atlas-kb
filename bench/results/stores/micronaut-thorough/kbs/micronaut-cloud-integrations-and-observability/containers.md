---
title: Containers
summary: C4 level 2 view of the six parts (aws, discovery-client, kafka, micrometer, tracing, mcp), how they group, and a table of every relationship with mechanism, confidence and evidence.
order: 20
sources:
  - micronaut-aws/index.md
  - micronaut-discovery-client/index.md
  - micronaut-kafka/architecture.md
  - micronaut-micrometer/architecture.md
  - micronaut-tracing/architecture.md
  - micronaut-mcp/architecture.md
---

# Containers

Each part is a multi-module Gradle library repository using the Micronaut build plugins. They are "containers" in the sense of independently released artifact sets, not running processes.

## Parts and grouping

| Group | Part | Responsibility | Knowledge base |
|---|---|---|---|
| Cloud and environment | `micronaut-aws` (v5.1.1) | Lambda handlers and custom runtime, API Gateway/ALB proxy, SDK v2 client factories, Secrets Manager / Parameter Store config, Cloud Map, CloudWatch Logs appender, Alexa | [overview](../micronaut-aws/index.md) |
| Cloud and environment | `micronaut-discovery-client` (v5.2.0) | Consul and Eureka registration and discovery; Consul, Vault, Spring Cloud Config configuration | [overview](../micronaut-discovery-client/index.md) |
| Messaging | `micronaut-kafka` (v6.3.1) | `@KafkaListener`, `@KafkaClient`, Kafka Streams, health and metrics | [overview](../micronaut-kafka/index.md) |
| Observability | `micronaut-micrometer` (v6.1.2) | Composite `MeterRegistry`, binders, 20+ registry modules, Observation API, `/metrics` and `/prometheus` | [overview](../micronaut-micrometer/index.md) |
| Observability | `micronaut-tracing` | OpenTelemetry stack and OpenTracing (Brave, Jaeger) stack, `@NewSpan`, HTTP/gRPC/Kafka/JDBC/R2DBC instrumentation | [overview](../micronaut-tracing/index.md) |
| AI integration | `micronaut-mcp` (2.2.0) | MCP server (stateless HTTP `POST /mcp` or stdio) and clients (Java SDK, LangChain4j) | [overview](../micronaut-mcp/index.md) |

No team ownership is stated in the sources; the grouping is by domain.

## Relationship diagram

```mermaid
flowchart LR
    subgraph obs["Observability"]
        mm["micronaut-micrometer"]
        tr["micronaut-tracing"]
    end
    subgraph msg["Messaging"]
        kafka["micronaut-kafka"]
    end
    subgraph ai["AI"]
        mcp["micronaut-mcp"]
    end
    subgraph cloud["Cloud and environment"]
        aws["micronaut-aws"]
        disc["micronaut-discovery-client"]
    end
    kafka -->|"optional compileOnly: micronaut-micrometer-core"| mm
    mcp -->|"optional compileOnly: micronaut-micrometer-core"| mm
    tr -->|"micronaut-kafka for OTel Kafka instrumentation"| kafka
    tr -.->|"inferred: SdkClientBuilderListener on SDK v2 clients"| aws
    mm -.->|"inferred: cloudwatch registry"| aws
    aws -.->|"inferred: parallel discovery and config sources"| disc
```

Solid edges are confirmed; dashed edges are inferred.

## Relationship table

| Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|
| Kafka metrics | micronaut-kafka | micronaut-micrometer | Optional `compileOnly` dependency on `io.micronaut.micrometer:micronaut-micrometer-core`; `KafkaConsumerMetrics`/`KafkaProducerMetrics` binders, config `micronaut.metrics.binders.kafka.*` | confirmed | [kafka › Interfaces](../micronaut-kafka/interfaces.md), [kafka › Observability](../micronaut-kafka/components/observability.md), [micrometer › Interfaces](../micronaut-micrometer/interfaces.md) |
| MCP server metrics | micronaut-mcp | micronaut-micrometer | Optional `compileOnly` dependency; `MicrometerMcpServerObserver` records timer `mcp.server.operation.duration`, needs a `MeterRegistry` bean | confirmed | [mcp › Interfaces](../micronaut-mcp/interfaces.md), [mcp › Server](../micronaut-mcp/components/server.md) |
| Kafka tracing | micronaut-tracing | micronaut-kafka | Build dependency `io.micronaut.kafka:micronaut-kafka` of `tracing-opentelemetry-kafka` (`KafkaTelemetry`, producer/consumer interceptors, `otel.instrumentation.kafka.*`) | confirmed | [tracing › Interfaces](../micronaut-tracing/interfaces.md), [tracing › OpenTelemetry](../micronaut-tracing/components/opentelemetry.md) |
| Brave Kafka instrumentation | micronaut-kafka | Brave (not in system) | Optional `brave-instrumentation-kafka-clients`; no match to micronaut-tracing named in the sources | inferred (external) | [kafka › Interfaces](../micronaut-kafka/interfaces.md) |
| AWS SDK client tracing | micronaut-tracing | micronaut-aws | `xray/SdkClientBuilderListener` instruments AWS SDK v2 clients; micronaut-aws builds clients through `AwsClientFactory`. Neither KB names the other | inferred | [tracing › OpenTelemetry](../micronaut-tracing/components/opentelemetry.md), [aws › Architecture](../micronaut-aws/architecture.md) |
| CloudWatch metrics | micronaut-micrometer | AWS CloudWatch (via `micrometer-registry-cloudwatch`) | Registry module with default namespace `micronaut`; separate from micronaut-aws's CloudWatch Logs appender, no code dependency found | inferred (shared service only) | [micrometer › Registries](../micronaut-micrometer/components/registries.md), [aws › Interfaces](../micronaut-aws/interfaces.md) |
| Discovery and config alternatives | micronaut-aws | micronaut-discovery-client | Both add `micronaut.config.import` sources and discovery implementations (Cloud Map vs Consul/Eureka); parallel, not dependent | inferred | [aws › Architecture](../micronaut-aws/architecture.md), [discovery-client › Architecture](../micronaut-discovery-client/architecture.md) |
| Health endpoint integration | kafka, mcp, discovery-client | Micronaut `micronaut-management` (not in system) | `HealthIndicator` beans (`kafka`, `kafkaStreams`, `mcp`) | confirmed (external) | [kafka › Interfaces](../micronaut-kafka/interfaces.md), [mcp › Interfaces](../micronaut-mcp/interfaces.md) |

## Shared foundation

All six depend on Micronaut core pieces rather than on each other: `micronaut-reactor` (discovery-client, kafka, micrometer, tracing, aws proxy), `micronaut-serde-api` (aws, kafka-streams, mcp), `micronaut-management` (micrometer, mcp, discovery-client), `micronaut-http-client` (discovery-client, tracing, mcp). See [Cross-cutting](cross-cutting.md).
