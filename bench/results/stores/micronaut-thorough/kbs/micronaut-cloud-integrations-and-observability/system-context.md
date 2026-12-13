---
title: System context
summary: C4 level 1 view of the Micronaut cloud integration and observability libraries - who uses them, which external systems (AWS, Consul, Kafka, Zipkin, Prometheus, MCP peers) they reach, and what crosses that boundary.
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

The "system" is a family of six **libraries** that a Micronaut application embeds to connect to its surroundings. None of them is a deployable service: every source KB states that the host application is the deployable unit ([micronaut-aws › Architecture](../micronaut-aws/architecture.md), [micronaut-kafka › Architecture](../micronaut-kafka/architecture.md), [micronaut-mcp › Architecture](../micronaut-mcp/architecture.md)). The system boundary is therefore the set of Maven artifacts, annotations and configuration properties an application developer adds, plus the network calls those libraries make on the application's behalf.

```mermaid
flowchart LR
    dev["Application developer"]
    subgraph sys["Micronaut cloud integrations and observability"]
        aws["micronaut-aws"]
        disc["micronaut-discovery-client"]
        kafka["micronaut-kafka"]
        mm["micronaut-micrometer"]
        tr["micronaut-tracing"]
        mcp["micronaut-mcp"]
    end
    app["Host Micronaut application"]
    awsSvc["AWS services and Lambda"]
    regs["Consul, Eureka, Vault, Spring Cloud Config"]
    broker["Kafka cluster"]
    metricsBackends["Monitoring backends and scrapers"]
    traceBackends["Zipkin, Jaeger, OTLP"]
    mcpPeers["MCP clients and remote MCP servers"]
    dev -->|"adds dependencies and config"| app
    app --> sys
    aws --> awsSvc
    disc --> regs
    kafka --> broker
    mm --> metricsBackends
    tr --> traceBackends
    mcp --> mcpPeers
```

## People and callers

| Actor | Interaction | Source |
|---|---|---|
| Application developer | Adds modules and sets properties (`aws.*`, `consul.client.*`, `kafka.*`, `micronaut.metrics.*`, `otel.*`, `tracing.*`, `micronaut.mcp.*`) | each KB's `interfaces.md` |
| API Gateway / ALB / Alexa | Deliver events or `POST /alexa` to functions built with micronaut-aws | [micronaut-aws › Architecture](../micronaut-aws/architecture.md) |
| Prometheus scraper / operator | `GET /prometheus`, `GET /metrics`, `GET /metrics/{name}` against the host app | [micronaut-micrometer › Interfaces](../micronaut-micrometer/interfaces.md) |
| MCP clients (AI agents, MCP Inspector) | `POST /mcp` (Streamable HTTP) or stdio | [micronaut-mcp › Interfaces](../micronaut-mcp/interfaces.md) |

## External systems

| External system | Used by | What flows |
|---|---|---|
| AWS Lambda Runtime API, AWS Lambda Invoke | micronaut-aws | Invocation polling, responses, `@FunctionClient` invokes |
| Secrets Manager, SSM Parameter Store, Cloud Map, CloudWatch Logs, S3, DynamoDB, SQS, SNS, SES, API Gateway Management API | micronaut-aws | SDK v2 calls, configuration reads, log writes |
| Consul, Eureka | micronaut-discovery-client | Registration, heartbeat, instance lookup, KV config and watch |
| Vault, Spring Cloud Config Server | micronaut-discovery-client | Configuration import |
| Kafka cluster | micronaut-kafka (and instrumented by micronaut-tracing) | Produce, consume, admin, Streams |
| Datadog, CloudWatch, Atlas, StatsD, OTLP and other metrics backends | micronaut-micrometer registries | Pushed metrics |
| Zipkin, Jaeger, OTLP collectors, X-Ray | micronaut-tracing | Spans |
| Remote MCP servers | micronaut-mcp clients | Tool, prompt and resource calls |

## What the boundary does not show

- The sources do not describe any data store owned by this system ([micronaut-mcp › Interfaces](../micronaut-mcp/interfaces.md) says so explicitly for MCP; the others list none).
- Coupling between the parts is almost entirely at build time (optional `compileOnly` dependencies, shared conventions); see [Containers](containers.md) and [Integration](integration.md).
