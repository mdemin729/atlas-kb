---
title: Micronaut cloud integrations and observability
summary: Six Micronaut libraries that connect an application to AWS, Consul/Eureka/Vault, Kafka, Micrometer metrics backends, OpenTelemetry/Zipkin tracing and MCP, all running in the host app's JVM.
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

This system is the set of Micronaut framework modules that connect a Micronaut application to its environment:

- **AWS**: Lambda, API Gateway/ALB, SDK clients, Secrets Manager / Parameter Store config, Cloud Map, CloudWatch Logs, Alexa.
- **Service discovery and distributed configuration**: Consul, Eureka, Vault, Spring Cloud Config.
- **Apache Kafka**: consumers, producers, Kafka Streams.
- **Micrometer metrics**: composite registry, 21 backends, `/metrics` and `/prometheus`.
- **Distributed tracing**: OpenTelemetry with Zipkin export, and legacy OpenTracing with Jaeger or Brave.
- **The Model Context Protocol**: MCP servers on `POST /mcp` or STDIO, and MCP clients.

All six parts are **libraries**. Nothing runs on its own: an application adds the artifacts it needs, and the parts then cooperate inside that application's JVM through shared Maven packages and bean contracts. There is no network traffic between the parts.

This wiki follows the C4 model. These pages cover the context and container levels. Each part's own knowledge base is the component level.

## System context

```mermaid
flowchart LR
    dev["Application developer"]
    ops["Operator / Prometheus"]
    aihost["MCP host / AI client"]
    subgraph app["Host Micronaut application"]
        aws["micronaut-aws"]
        disc["micronaut-discovery-client"]
        kafka["micronaut-kafka"]
        mm["micronaut-micrometer"]
        tr["micronaut-tracing"]
        mcp["micronaut-mcp"]
    end
    awscloud["AWS"]
    registry["Consul, Eureka, Vault,<br/>Spring Cloud Config"]
    broker["Kafka cluster"]
    mbackends["Metrics backends"]
    tbackends["Zipkin, OTLP, Jaeger"]

    dev -->|"dependencies and configuration"| app
    ops -->|"GET /metrics, /prometheus, /health"| mm
    aihost -->|"POST /mcp or stdio"| mcp
    aws <-->|"Lambda, SDK, config, Cloud Map"| awscloud
    disc -->|"register, discover, config"| registry
    kafka -->|"consume, produce"| broker
    mm -->|"push meters"| mbackends
    tr -->|"export spans"| tbackends
    mm -->|"CloudWatch registry on aws-sdk-v2"| aws
    tr -->|"wraps Kafka clients"| kafka
    kafka -->|"metrics reporters"| mm
    aws -->|"uses discovery-client"| disc
```

Only confirmed in-system relationships are drawn here. [Containers](containers.md) also shows the inferred ones.

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| micronaut-aws | Lambda handlers, API Gateway/ALB proxy, custom runtime, SDK v2 client beans, Secrets Manager / Parameter Store config import, Cloud Map discovery, CloudWatch logging, Alexa | [micronaut-aws](../micronaut-aws/index.md) |
| micronaut-discovery-client | Registration and discovery with Consul or Eureka. Config import from Consul KV, Vault and Spring Cloud Config | [micronaut-discovery-client](../micronaut-discovery-client/index.md) |
| micronaut-kafka | Annotated Kafka consumers, producers and Kafka Streams, with health, metrics and Brave tracing hooks | [micronaut-kafka](../micronaut-kafka/index.md) |
| micronaut-micrometer | Composite meter registry, binders, `@Timed`/`@Counted`/`@Observed`, metrics and Prometheus endpoints, 21 backend registries | [micronaut-micrometer](../micronaut-micrometer/index.md) |
| micronaut-tracing | OpenTelemetry tracing for HTTP, gRPC, JDBC, R2DBC, Kafka, UCP and AWS SDK, Zipkin export, and legacy OpenTracing (Jaeger, Brave) | [micronaut-tracing](../micronaut-tracing/index.md) |
| micronaut-mcp | MCP servers from `@Tool`/`@Prompt`/`@Resource` beans, plus MCP Java SDK and LangChain4j client beans | [micronaut-mcp](../micronaut-mcp/index.md) |

## Pages

- [System context](system-context.md): C4 level 1. Who uses the six libraries, which external systems they talk to (AWS, Consul, Eureka, Vault, Kafka, metrics and tracing backends, MCP hosts), and what crosses that boundary.
- [Containers](containers.md): C4 level 2. The six libraries grouped into cloud platform, messaging, observability and AI integration, with a diagram and a table of every library-to-library relationship and its confidence.
- [Integration](integration.md): the contracts between the libraries (shared Maven packages, in-process bean and listener contracts, Kafka record headers, config-import schemes, endpoints) and the list of interfaces with no match.
- [Cross-part flows](flows.md): sequence diagrams for a traced and metered Kafka send and receive, metrics pushed to CloudWatch through micronaut-aws, a traced AWS SDK call, a metered MCP tool call, and multi-provider config import.
- [Cross-cutting concerns](cross-cutting.md): conventions shared by all six libraries. Covers activation by classpath and property, config import, secrets, health indicators, metrics and trace propagation, GraalVM support, build, BOMs and versions.
