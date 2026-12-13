---
title: Micronaut cloud integrations and observability
summary: Six Micronaut library collections that connect an application to AWS, service discovery and config servers, Kafka, Micrometer metrics, distributed tracing and the Model Context Protocol.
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

This system is the set of Micronaut modules that connect an application to its surroundings: AWS (Lambda, SDK v2, config, Alexa), service discovery and remote configuration (Consul, Eureka, Vault, Spring Cloud Config), Kafka, Micrometer metrics, distributed tracing and MCP. All six parts are libraries added to the application's classpath, not deployed services, and they are loosely coupled. Only three inter-part links are declared: Kafka and MCP use Micrometer optionally, and tracing instruments Kafka. This wiki follows the C4 model: context and container levels here, component level in the source knowledge bases.

```mermaid
flowchart LR
    app["Micronaut application"]
    subgraph sys["This system"]
        aws["micronaut-aws"]
        disc["micronaut-discovery-client"]
        kafka["micronaut-kafka"]
        mic["micronaut-micrometer"]
        trc["micronaut-tracing"]
        mcp["micronaut-mcp"]
    end
    ext["AWS, Consul, Vault, Kafka, Zipkin, Prometheus, MCP peers"]
    app --> sys
    sys --> ext
    kafka -.-> mic
    mcp -.-> mic
    trc --> kafka
```

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| micronaut-aws | Lambda handlers and custom runtime, API Gateway/ALB proxy, SDK v2 clients, Secrets Manager and Parameter Store config, CloudWatch logging, Alexa | [micronaut-aws](../micronaut-aws/index.md) |
| micronaut-discovery-client | Consul and Eureka registration and discovery; Consul, Vault, Spring Cloud Config configuration | [micronaut-discovery-client](../micronaut-discovery-client/index.md) |
| micronaut-kafka | Kafka producers, consumers and Streams via annotations, with health and metrics | [micronaut-kafka](../micronaut-kafka/index.md) |
| micronaut-micrometer | Metric registries, binders, observation API, `/metrics` and `/prometheus` | [micronaut-micrometer](../micronaut-micrometer/index.md) |
| micronaut-tracing | OpenTelemetry and OpenTracing (Brave, Jaeger) tracing, span annotations, HTTP, gRPC, Kafka and DB instrumentation | [micronaut-tracing](../micronaut-tracing/index.md) |
| micronaut-mcp | MCP server (`POST /mcp`, stdio) and MCP clients (Java SDK, LangChain4j) | [micronaut-mcp](../micronaut-mcp/index.md) |

## Pages

- [System context](system-context.md): C4 level 1, external systems and what crosses the boundary.
- [Containers](containers.md): the parts by domain, relationship diagram and table with confidence levels.
- [Integration contracts](integration.md): shared packages, endpoints, external protocols, config conventions and unmatched interfaces.
- [Flows](flows.md): Kafka with metrics and tracing, config import, Lambda proxy request, MCP tool call.
- [Cross-cutting conventions](cross-cutting.md): opt-in activation, optional dependencies, config, observability and security conventions.
