---
title: Cross-part flows
summary: End-to-end scenarios that cross part boundaries - Kafka client metrics into Micrometer, Kafka tracing, an MCP tool call measured and scraped, and configuration import from AWS or Consul at startup.
order: 40
sources:
  - micronaut-kafka/components/observability.md
  - micronaut-tracing/components/opentelemetry.md
  - micronaut-tracing/flows.md
  - micronaut-mcp/flows.md
  - micronaut-mcp/components/server.md
  - micronaut-micrometer/architecture.md
  - micronaut-micrometer/interfaces.md
  - micronaut-aws/flows.md
  - micronaut-discovery-client/flows.md
---

# Cross-part flows

Per-part flows (proxy request, custom runtime loop, registration, consume with retry, `@NewSpan`, ...) live in each part's `flows.md`. This page covers only scenarios where more than one part participates. All of them depend on the host application putting the optional artifacts on its classpath.

## 1. Kafka client metrics reach a monitoring backend

`micronaut-kafka` declares `micronaut-micrometer-core` as `compileOnly`, so the application must add it. `KafkaConsumerMetrics` and `KafkaProducerMetrics` are registered when `micronaut.metrics.binders.kafka.enabled` is true (the default), and Kafka `MetricsReporter`s feed Micrometer meters ([kafka › Observability](../micronaut-kafka/components/observability.md)). `micronaut-micrometer` assembles the composite `MeterRegistry` from every registry bean and exports it ([micrometer › Architecture](../micronaut-micrometer/architecture.md)).

```mermaid
sequenceDiagram
    participant app as Host application
    participant k as micronaut-kafka
    participant mm as micronaut-micrometer
    participant reg as Registry module
    participant ext as Backend or scraper
    app->>mm: composite MeterRegistry created from registry beans
    app->>k: start listeners and producers
    k->>mm: Kafka consumer and producer metrics bound as meters
    reg->>ext: push metrics (for example Datadog, CloudWatch)
    ext->>mm: GET /prometheus when the prometheus registry is used
```

Whether the Kafka binders are skipped when no `MeterRegistry` exists is not determined from the pages read; micrometer's `@RequiresMetrics` requires a `MeterRegistry` bean for its own binders.

## 2. Tracing a Kafka produce and consume

`tracing-opentelemetry-kafka` depends on `micronaut-kafka` and contributes `KafkaTelemetry`, producer/consumer interceptors and `*TracingInstrumentation` wrappers, configured by `otel.instrumentation.kafka.*` (`enabled`, `included-topics`, `excluded-topics`, `captured-headers`, ...) ([tracing › OpenTelemetry](../micronaut-tracing/components/opentelemetry.md)). The OpenTelemetry SDK bean comes from `DefaultOpenTelemetryFactory`, which maps `otel.*` properties and defaults exporters to `none` unless a Zipkin `Sender` bean or `otel.traces.exporter` is set ([tracing › Flows](../micronaut-tracing/flows.md)).

```mermaid
sequenceDiagram
    participant p as Producer app
    participant kt as tracing-opentelemetry-kafka
    participant k as micronaut-kafka
    participant b as Kafka cluster
    participant c as Consumer app
    participant z as Zipkin or OTLP collector
    p->>kt: @KafkaClient send intercepted
    kt->>k: record with propagation headers
    k->>b: produce
    b->>c: consume via @KafkaListener
    c->>kt: consumer interceptor continues the trace
    kt->>z: spans exported by the SDK
```

How exactly headers are injected and read is not detailed in the pages read; the diagram shows the roles only.

## 3. An MCP tool call, measured and scraped

A tool call follows the path in [mcp › Flows](../micronaut-mcp/flows.md): `McpTransportSecurityFilter` checks `Origin` and `MCP-Protocol-Version`, `McpController` parses the JSON-RPC message, the stateless handler invokes the `@Tool` method. If Micrometer is on the classpath and a `MeterRegistry` bean exists, `MicrometerMcpServerObserver` records `mcp.server.operation.duration` (tags `mcp.method.name`, `mcp.primitive.name`, `error.type`), enabled by `micronaut.mcp.server.metrics.enabled` ([mcp › Server](../micronaut-mcp/components/server.md)).

```mermaid
sequenceDiagram
    participant a as MCP client
    participant s as micronaut-mcp server
    participant mm as micronaut-micrometer
    participant sc as Scraper
    a->>s: POST /mcp tools/call
    s->>s: validate headers, invoke tool
    s->>mm: record mcp.server.operation.duration
    s-->>a: JSON or event stream response
    sc->>mm: GET /prometheus or GET /metrics
```

Because the controller is a normal Micronaut `@Controller`, Micronaut filters, security, metrics and tracing apply to it ([mcp › Architecture](../micronaut-mcp/architecture.md)); that the tracing filters of micronaut-tracing wrap `/mcp` is therefore likely but not stated by either KB.

## 4. Configuration import at startup (AWS or Consul/Vault)

Both `micronaut-aws` and `micronaut-discovery-client` plug into `micronaut.config.import`; neither calls the other. Secrets Manager and Parameter Store provide importers in micronaut-aws ([aws › Distributed configuration](../micronaut-aws/components/distributed-configuration.md)); `consul://`, `vault://` and `springcloud://` URIs resolve to `PropertySourceImporter` services in discovery-client, which builds a private minimal `ApplicationContext` via `RemoteConfigImporterContextFactory` ([discovery-client › Architecture](../micronaut-discovery-client/architecture.md)).

```mermaid
sequenceDiagram
    participant app as Application startup
    participant imp as Config importers
    participant aws as Secrets Manager or Parameter Store
    participant kv as Consul, Vault or Spring Cloud Config
    app->>imp: resolve micronaut.config.import entries
    imp->>aws: read secrets or parameters (micronaut-aws)
    imp->>kv: read KV, secrets or config (discovery-client)
    imp-->>app: property sources merged into environment
```

Properties loaded this way can include settings for the other parts (`kafka.bootstrap.servers`, `micronaut.metrics.export.*`, `otel.*`), but no source page documents such a combination; treat that as a general property of Micronaut configuration, not a documented flow.
