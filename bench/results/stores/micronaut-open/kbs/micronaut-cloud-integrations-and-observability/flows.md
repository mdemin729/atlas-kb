---
title: Flows
summary: End-to-end scenarios across the parts - Kafka consume with metrics and tracing, startup configuration import, API Gateway request on Lambda with metrics, and an MCP tool call.
order: 40
sources:
  - micronaut-kafka/components/observability.md
  - micronaut-tracing/components/opentelemetry.md
  - micronaut-aws/architecture.md
  - micronaut-aws/interfaces.md
  - micronaut-discovery-client/architecture.md
  - micronaut-mcp/architecture.md
  - micronaut-mcp/components/server.md
  - micronaut-micrometer/architecture.md
---

# Flows

These scenarios cross part boundaries. The detail inside each part is in its own flows page: [aws](../micronaut-aws/flows.md), [discovery-client](../micronaut-discovery-client/flows.md), [kafka](../micronaut-kafka/flows.md), [tracing](../micronaut-tracing/flows.md), [mcp](../micronaut-mcp/flows.md).

## 1. Kafka record consumed, with metrics and tracing

The application adds `micronaut-kafka`, `micronaut-micrometer-core` and `micronaut-tracing-opentelemetry-kafka`. Which of the optional links are active depends on the classpath. How tracing hooks into the Kafka consumer (interceptors versus wrappers) is described in [tracing › OpenTelemetry](../micronaut-tracing/components/opentelemetry.md) (`otel.instrumentation.kafka.wrapper`).

```mermaid
sequenceDiagram
    participant broker as Kafka cluster
    participant kafka as micronaut-kafka consumer
    participant otel as tracing-opentelemetry-kafka
    participant app as Application listener
    participant mic as micronaut-micrometer registry
    participant zip as Zipkin or OTLP backend
    broker->>kafka: poll returns records
    kafka->>otel: consumer interceptor or wrapper
    otel->>app: invoke @Topic method with active span
    app-->>kafka: return
    kafka->>mic: KafkaConsumerMetrics via MetricsReporter
    otel->>zip: export span
```

## 2. Startup configuration import

Both `micronaut-aws` and `micronaut-discovery-client` provide `PropertySourceImporter`-style importers selected through `micronaut.config.import`. The discovery client builds a minimal private `ApplicationContext` to reuse its HTTP clients ([discovery-client › Architecture](../micronaut-discovery-client/architecture.md)). A Consul KV change can be watched with blocking queries.

```mermaid
sequenceDiagram
    participant app as Micronaut application
    participant disc as discovery-client importer
    participant awsimp as aws secretsmanager or parameter-store importer
    participant consul as Consul or Vault
    participant aws as AWS Secrets Manager or SSM
    app->>disc: micronaut.config.import consul:// or vault://
    disc->>consul: HTTP read of key or secret
    consul-->>disc: properties
    app->>awsimp: micronaut.config.import for AWS
    awsimp->>aws: SDK read
    aws-->>awsimp: properties
    disc-->>app: PropertySource
    awsimp-->>app: PropertySource
```

Which exact import URI scheme the AWS importers use is documented in [aws › Distributed configuration](../micronaut-aws/components/distributed-configuration.md), not restated here. Using both in one application is possible by design of the import mechanism but is not documented as a tested combination in the sources.

## 3. API Gateway request on Lambda, with metrics

`function-aws-api-proxy` reuses Micronaut controllers through the servlet layer ([aws › Architecture](../micronaut-aws/architecture.md)). Whether `micronaut-micrometer` HTTP filters see these requests (they are written for Micronaut HTTP server filters) is not determined from the sources.

```mermaid
sequenceDiagram
    participant gw as API Gateway or ALB
    participant rt as AWS Lambda runtime
    participant proxy as function-aws-api-proxy
    participant ctrl as Application controller
    gw->>rt: invoke function with proxy event
    rt->>proxy: ApiGatewayProxyRequestEventFunction handleRequest
    proxy->>ctrl: ServletHttpHandler dispatch
    ctrl-->>proxy: response
    proxy-->>gw: proxy response event
```

In a custom runtime, `MicronautLambdaRuntime` polls `/2018-06-01/runtime/invocation/next` on `AWS_LAMBDA_RUNTIME_API` instead of the AWS-managed Java runtime calling the handler.

## 4. MCP tool call with metrics

```mermaid
sequenceDiagram
    participant agent as MCP client or AI agent
    participant ctrl as McpController POST /mcp
    participant sec as McpTransportSecurityFilter
    participant reg as ToolRegistry
    participant tool as Tool method
    participant obs as MicrometerMcpServerObserver
    agent->>sec: POST /mcp tools/call
    sec->>ctrl: Origin and MCP-Protocol-Version valid
    ctrl->>reg: look up tool
    reg->>tool: invoke
    tool-->>ctrl: result
    ctrl->>obs: record mcp.server.operation.duration
    ctrl-->>agent: JSON-RPC response or event stream
```

The timer is recorded only when Micrometer and a `MeterRegistry` bean are present and `micronaut.mcp.server.metrics.enabled` is true ([mcp › Server](../micronaut-mcp/components/server.md)). The registry then exports it like any other meter, for example at `GET /prometheus`.
