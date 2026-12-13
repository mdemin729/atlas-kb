---
title: Micronaut cloud integrations and observability
summary: Six Micronaut library families that connect an application to AWS, service discovery, Kafka, Micrometer metrics, distributed tracing and MCP, linked mainly by optional build-time dependencies.
order: 0
sources:
  - micronaut-aws/index.md
  - micronaut-discovery-client/index.md
  - micronaut-kafka/index.md
  - micronaut-micrometer/index.md
  - micronaut-tracing/index.md
  - micronaut-mcp/index.md
---

# Micronaut cloud integrations and observability

This system is the set of Micronaut modules that connect an application to its surroundings: AWS, service discovery and remote configuration, Kafka, Micrometer metrics, distributed tracing and the Model Context Protocol. Each part is a library repository, not a service; the host application is the deployable unit. This wiki follows the C4 model: context and container levels here, component detail in the source knowledge bases.

```mermaid
flowchart LR
    app["Host Micronaut application"]
    aws["micronaut-aws"]
    disc["micronaut-discovery-client"]
    kafka["micronaut-kafka"]
    mm["micronaut-micrometer"]
    tr["micronaut-tracing"]
    mcp["micronaut-mcp"]
    app --> aws
    app --> disc
    app --> kafka
    app --> mm
    app --> tr
    app --> mcp
    kafka -->|"metrics"| mm
    mcp -->|"metrics"| mm
    tr -->|"Kafka instrumentation"| kafka
    aws --> ext1["AWS services"]
    disc --> ext2["Consul, Eureka, Vault, Spring Cloud Config"]
    kafka --> ext3["Kafka cluster"]
    mm --> ext4["Monitoring backends"]
    tr --> ext5["Zipkin, Jaeger, OTLP"]
    mcp --> ext6["MCP peers"]
```

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| micronaut-aws | Lambda handlers and custom runtime, API Gateway/ALB proxy, SDK v2 clients, Secrets Manager and Parameter Store config, CloudWatch logging, Alexa | [micronaut-aws](../micronaut-aws/index.md) |
| micronaut-discovery-client | Consul and Eureka registration and discovery; Consul, Vault and Spring Cloud Config configuration | [micronaut-discovery-client](../micronaut-discovery-client/index.md) |
| micronaut-kafka | Kafka producers, consumers and Kafka Streams through annotations, with health and metrics | [micronaut-kafka](../micronaut-kafka/index.md) |
| micronaut-micrometer | Metric registries, binders, HTTP/JDBC instrumentation, Observation API, `/metrics` and `/prometheus` | [micronaut-micrometer](../micronaut-micrometer/index.md) |
| micronaut-tracing | OpenTelemetry and OpenTracing (Brave, Jaeger) tracing with HTTP, gRPC, Kafka and database instrumentation | [micronaut-tracing](../micronaut-tracing/index.md) |
| micronaut-mcp | MCP server (HTTP `POST /mcp` or stdio) and MCP clients (Java SDK, LangChain4j) | [micronaut-mcp](../micronaut-mcp/index.md) |

## Pages

- [System context](system-context.md): C4 level 1, people, external systems and what crosses the boundary.
- [Containers](containers.md): C4 level 2, the six parts, grouping and the relationship table with confidence.
- [Integration contracts](integration.md): matched artifacts and endpoints, shared packages, and the unmatched interfaces.
- [Cross-part flows](flows.md): Kafka metrics, Kafka tracing, an MCP tool call measured and scraped, and configuration import.
- [Cross-cutting conventions](cross-cutting.md): opt-in activation, config prefixes, health and metrics exposure, build and native-image conventions.
