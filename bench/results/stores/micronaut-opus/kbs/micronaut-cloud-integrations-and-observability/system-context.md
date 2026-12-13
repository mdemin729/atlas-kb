---
title: System context
summary: C4 level 1 - who uses the six Micronaut integration libraries, which external systems (AWS, Consul, Eureka, Vault, Kafka, metrics and tracing backends, MCP hosts) they talk to, and what crosses that boundary.
order: 10
sources:
  - micronaut-aws/index.md
  - micronaut-aws/architecture.md
  - micronaut-aws/interfaces.md
  - micronaut-discovery-client/architecture.md
  - micronaut-discovery-client/interfaces.md
  - micronaut-kafka/architecture.md
  - micronaut-kafka/interfaces.md
  - micronaut-micrometer/architecture.md
  - micronaut-micrometer/interfaces.md
  - micronaut-tracing/architecture.md
  - micronaut-tracing/interfaces.md
  - micronaut-mcp/architecture.md
  - micronaut-mcp/interfaces.md
---

# System context

## What the system is

"Micronaut cloud integrations and observability" is a family of six **libraries** from the `micronaut-projects` GitHub organisation. Each connects a Micronaut application to one part of its environment. None of them is a deployable service. Each publishes Maven artifacts that an application adds to its classpath. At startup, Micronaut dependency injection turns on the library's beans, guarded by `@Requires` conditions. All runtime behaviour therefore happens **inside the host application's JVM process**, and the "system boundary" is the edge of that process. Every source knowledge base says this about its own repository ([micronaut-aws › Architecture](../micronaut-aws/architecture.md), [micronaut-discovery-client › Architecture](../micronaut-discovery-client/architecture.md), [micronaut-kafka › Architecture](../micronaut-kafka/architecture.md), [micronaut-micrometer › Architecture](../micronaut-micrometer/architecture.md), [micronaut-tracing › Architecture](../micronaut-tracing/architecture.md), [micronaut-mcp › Architecture](../micronaut-mcp/architecture.md)).

```mermaid
flowchart LR
    dev["Application developer<br/>adds artifacts, config, annotations"]
    ops["Operator / Prometheus scraper"]
    aihost["MCP host / AI client"]
    subgraph app["Host Micronaut application (JVM)"]
        libs["Micronaut cloud integrations and observability<br/>aws, discovery-client, kafka,<br/>micrometer, tracing, mcp"]
    end
    aws["AWS<br/>Lambda, API Gateway, ALB, SDK service APIs,<br/>Secrets Manager, Parameter Store, Cloud Map"]
    disc["Consul, Eureka, Vault,<br/>Spring Cloud Config Server"]
    kafka["Apache Kafka cluster"]
    metrics["Metrics backends<br/>CloudWatch, Datadog, OTLP, StatsD, Pushgateway ..."]
    traces["Trace backends<br/>Zipkin, OTLP targets, Jaeger"]
    mcpremote["Remote / local MCP servers"]
    alexa["Alexa Skills Kit"]

    dev -->|"Maven dependencies, configuration"| libs
    ops -->|"GET /metrics, GET /prometheus, /health"| app
    aihost -->|"POST /mcp or stdio"| libs
    aws -->|"invokes Lambda handlers"| libs
    libs -->|"SDK calls, Runtime API, config, discovery"| aws
    libs -->|"register, heartbeat, discover, read config"| disc
    libs -->|"consume, produce, admin, streams"| kafka
    libs -->|"push via Micrometer registries"| metrics
    libs -->|"export spans"| traces
    libs -->|"MCP client requests"| mcpremote
    alexa -->|"skill requests"| libs
```

## People

| Actor | How they interact | Evidence |
|---|---|---|
| Application developer | Picks the artifacts, writes configuration (`aws.*`, `consul.client.*`, `kafka.*`, `micronaut.metrics.*`, `otel.*`, `micronaut.mcp.*` and so on), and annotates beans (`@KafkaListener`, `@Timed`, `@NewSpan`, `@Tool`, ...) | every source's architecture page |
| Operator / metrics scraper | Reads `GET /metrics`, `GET /prometheus` and the management `/health` endpoint of the host application | [micronaut-micrometer › Interfaces](../micronaut-micrometer/interfaces.md), [micronaut-kafka › Configuration and observability](../micronaut-kafka/components/configuration-and-observability.md) |
| MCP host / AI client (IDE, desktop assistant, agent) | Calls the application's tools, prompts and resources over `POST /mcp` or STDIO | [micronaut-mcp › Architecture](../micronaut-mcp/architecture.md) |

## External systems and what crosses the boundary

| External system | Direction | What flows | Used by | Evidence |
|---|---|---|---|---|
| AWS Lambda (managed runtime or Runtime API), API Gateway REST/HTTP API, ALB | inbound and outbound | Proxy events into handlers. The custom runtime polls `GET /2018-06-01/runtime/invocation/next` and posts responses and errors | micronaut-aws | [micronaut-aws › Interfaces](../micronaut-aws/interfaces.md) |
| AWS service APIs (S3, DynamoDB, SES, SNS, SQS, SSM, Secrets Manager, Cloud Map, CloudWatch Logs, Lambda) | outbound | SDK v2/v1 calls, config reads (`/config/` prefix), Cloud Map registration, log shipping, `Invoke` | micronaut-aws | [micronaut-aws › Interfaces](../micronaut-aws/interfaces.md) |
| EC2 instance metadata `169.254.169.254` | outbound | Instance identity and metadata | micronaut-aws | [micronaut-aws › Interfaces](../micronaut-aws/interfaces.md) |
| Alexa Skills Kit service, `s3.amazonaws.com` | inbound / outbound | Skill requests (Lambda or `POST /alexa`). The signing certificate chain is downloaded from S3 | micronaut-aws | [micronaut-aws › Alexa](../micronaut-aws/components/alexa.md) |
| HashiCorp Consul agent (`/v1`, default `localhost:8500`) | outbound | Registration, TTL heartbeats, service lookup, KV reads and blocking-query watches | micronaut-discovery-client | [micronaut-discovery-client › Interfaces](../micronaut-discovery-client/interfaces.md) |
| Netflix Eureka (`/eureka`, default port 8761) | outbound | Registration, heartbeats, status, lookup | micronaut-discovery-client | same |
| HashiCorp Vault (KV v1/v2), Spring Cloud Config Server | outbound | Property sources via `vault://` and `springcloud://` | micronaut-discovery-client | same |
| Apache Kafka cluster (`kafka.bootstrap.servers`, default `localhost:9092`) | outbound | Consume, produce, admin and streams protocols. Topics are application-defined | micronaut-kafka (traced by micronaut-tracing) | [micronaut-kafka › Interfaces](../micronaut-kafka/interfaces.md) |
| Metrics backends (21 Micrometer registries, including Amazon CloudWatch, Google Cloud Monitoring and Prometheus Pushgateway) | outbound (push), inbound (Prometheus pull) | Meters, pushed by Micrometer or scraped from `/prometheus` | micronaut-micrometer | [micronaut-micrometer › Registries](../micronaut-micrometer/components/registries.md) |
| GCE metadata server `metadata.google.internal` | outbound | Stackdriver project-id fallback | micronaut-micrometer | [micronaut-micrometer › Interfaces](../micronaut-micrometer/interfaces.md) |
| Zipkin (`POST /api/v2/spans`, default `http://localhost:9411`), OTLP or other OTel exporter targets, Jaeger | outbound | Spans | micronaut-tracing | [micronaut-tracing › Interfaces](../micronaut-tracing/interfaces.md) |
| Peer services | both | Trace context in HTTP, gRPC and Kafka headers | micronaut-tracing | [micronaut-tracing › Architecture](../micronaut-tracing/architecture.md) |
| Remote Streamable-HTTP MCP servers, local STDIO MCP server processes | outbound | MCP client requests, optionally carrying the caller's `Authorization` header | micronaut-mcp | [micronaut-mcp › Interfaces](../micronaut-mcp/interfaces.md) |

## Platform dependencies inside the process

All six libraries build on Micronaut core modules that are **outside this system** and have no knowledge base here: `micronaut-http-client(-core)`, `micronaut-http-server`, `micronaut-management` (health and management endpoints), `micronaut-discovery-core`, `micronaut-serde`, `micronaut-reactor`, `micronaut-validation`, `micronaut-retry`. They appear in every source's "consumes" list. The [integration page](integration.md#shared-external-platform-libraries) lists which part uses which.

## Where to go next

- [Containers](containers.md): the six parts and the relationships between them.
- [Integration](integration.md): the contracts that join them.
- [Flows](flows.md): end-to-end scenarios that cross part boundaries.
