---
title: System context
summary: C4 level 1 view of the Micronaut cloud-integration and observability modules - who uses them, which external systems (AWS, Consul, Kafka, Zipkin, Prometheus, MCP peers) they touch, and what crosses the boundary.
order: 10
sources:
  - micronaut-aws/architecture.md
  - micronaut-discovery-client/architecture.md
  - micronaut-kafka/architecture.md
  - micronaut-micrometer/architecture.md
  - micronaut-tracing/architecture.md
  - micronaut-mcp/architecture.md
---

# System context

The system is six independent **library collections**, not a deployable service. Each is a Gradle multi-project published as Maven artifacts. A Micronaut application (or Lambda function) adds the modules it needs, and Micronaut's compile-time bean wiring activates them from classpath and configuration. Everything below happens inside the host application's process.

## Context diagram

```mermaid
flowchart LR
    dev["Application developer"]
    subgraph sys["Micronaut cloud integrations and observability"]
        aws["micronaut-aws"]
        disc["micronaut-discovery-client"]
        kafka["micronaut-kafka"]
        mic["micronaut-micrometer"]
        trc["micronaut-tracing"]
        mcp["micronaut-mcp"]
    end
    awsSvc["AWS services and Lambda Runtime API"]
    gw["API Gateway, ALB, Alexa"]
    reg["Consul, Eureka, Vault, Spring Cloud Config"]
    broker["Kafka cluster"]
    backends["Metric backends and Prometheus scrapers"]
    tbackends["Zipkin, Jaeger, OTLP collectors"]
    peers["MCP clients and remote MCP servers"]
    dev -->|"adds Maven dependencies"| sys
    aws -->|"SDK v2, Runtime API"| awsSvc
    gw -->|"proxy events, POST /alexa"| aws
    disc -->|"HTTP register, discover, config"| reg
    kafka -->|"Kafka protocol"| broker
    mic -->|"push export, GET /prometheus"| backends
    trc -->|"export spans"| tbackends
    peers -->|"POST /mcp or stdio"| mcp
    mcp -->|"HTTP or stdio"| peers
```

## Actors and external systems

| Actor / system | Relation to the system | Parts involved | Source |
|---|---|---|---|
| Application developer | Adds artifacts, sets configuration properties | all | each part's `index.md` |
| AWS Lambda Runtime API, AWS Lambda | Custom runtime loop; `@FunctionClient` invocation | micronaut-aws | [micronaut-aws › Interfaces](../micronaut-aws/interfaces.md) |
| Amazon S3, DynamoDB, SQS, SNS, SES, API Gateway Management, Secrets Manager, Parameter Store, Cloud Map, CloudWatch Logs | SDK v2 clients, config sources, discovery, log appender | micronaut-aws | [micronaut-aws › Interfaces](../micronaut-aws/interfaces.md) |
| API Gateway, ALB, Alexa | Deliver proxy events or `POST /alexa` into the app | micronaut-aws | [micronaut-aws › Architecture](../micronaut-aws/architecture.md) |
| Consul, Eureka | Registration, heartbeat, discovery, Consul KV config | micronaut-discovery-client | [micronaut-discovery-client › Interfaces](../micronaut-discovery-client/interfaces.md) |
| Vault, Spring Cloud Config Server | Configuration import | micronaut-discovery-client | same |
| Kafka cluster | Produce, consume, admin, Streams | micronaut-kafka | [micronaut-kafka › Interfaces](../micronaut-kafka/interfaces.md) |
| Monitoring backends (Datadog, CloudWatch, OTLP, Prometheus and others) | Receive metrics pushed by registry modules | micronaut-micrometer | [micronaut-micrometer › Interfaces](../micronaut-micrometer/interfaces.md) |
| Scraper / operator | Reads `GET /metrics`, `GET /prometheus` | micronaut-micrometer | same |
| Zipkin, Jaeger, OTLP and other OTel exporters | Receive spans | micronaut-tracing | [micronaut-tracing › Interfaces](../micronaut-tracing/interfaces.md) |
| MCP clients (AI agents, MCP Inspector) | Call `POST /mcp` or stdio | micronaut-mcp | [micronaut-mcp › Interfaces](../micronaut-mcp/interfaces.md) |
| Remote MCP servers | Targets of the MCP client modules | micronaut-mcp | same |

## What crosses the boundary

- **Inbound requests:** API Gateway / ALB proxy events and `POST /alexa` (aws), `POST /mcp` (mcp), `GET /metrics`, `GET /metrics/{name}`, `GET /prometheus` (micrometer).
- **Outbound calls:** AWS API calls, Consul/Eureka/Vault/Spring Cloud Config HTTP, Kafka protocol, span and metric exports, MCP client connections.
- **Build-time:** Maven artifacts and BOMs (`micronaut-aws-bom`, `micronaut-discovery-client-bom`, `micronaut-kafka-bom`, `micronaut-micrometer-bom`, `micronaut-tracing-bom`, `micronaut-mcp-bom`).
- **Shared Micronaut platform:** all six depend on Micronaut core modules (management, http-client, serde, reactor) that belong to other knowledge bases and are outside this system.

How the parts relate to each other is in [Containers](containers.md); the contracts are in [Integration](integration.md).
