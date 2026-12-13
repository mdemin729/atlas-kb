---
title: Cross-cutting conventions
summary: Conventions shared by the six parts - opt-in activation by classpath and properties, compileOnly optional dependencies, GraalVM readiness, config import, health and metrics, BOMs and build plugins.
order: 50
sources:
  - micronaut-aws/architecture.md
  - micronaut-discovery-client/architecture.md
  - micronaut-kafka/architecture.md
  - micronaut-micrometer/architecture.md
  - micronaut-tracing/architecture.md
  - micronaut-mcp/architecture.md
---

# Cross-cutting conventions

## Activation and packaging

| Convention | Evidence |
|---|---|
| Libraries, not services: each repository publishes one artifact per capability under its own group (`io.micronaut.aws`, `io.micronaut.discovery`, `io.micronaut.kafka`, `io.micronaut.micrometer`, `io.micronaut.tracing`, `io.micronaut.mcp`) with `useStandardizedProjectNames` naming | each Architecture page |
| Opt-in by classpath and property: `@Requires(classes=...)`, `@Requires(property=...)`, `*.enabled`. Examples: `consul.client.*`, `micronaut.metrics.enabled`, `otel.instrumentation.kafka.enabled`, `micronaut.mcp.server.enabled` | [discovery-client](../micronaut-discovery-client/architecture.md), [micrometer](../micronaut-micrometer/architecture.md), [tracing](../micronaut-tracing/architecture.md), [mcp](../micronaut-mcp/architecture.md) |
| Optional integrations are `compileOnly` (AWS SDK clients, Micrometer in kafka and mcp, Brave in kafka, Netty/JDBC in micrometer) so the application chooses what to add | [aws](../micronaut-aws/architecture.md), [kafka](../micronaut-kafka/architecture.md), [micrometer](../micronaut-micrometer/architecture.md) |
| Compile-time DI and AOP, avoiding reflection; GraalVM native-image tests in CI for every part (`@TypeHint`, `META-INF/native-image`) | all Architecture pages |
| A BOM per part (`micronaut-aws-bom`, `micronaut-discovery-client-bom`, `micronaut-kafka-bom`, `micronaut-micrometer-bom`, `micronaut-tracing-bom`, `micronaut-mcp-bom`) | each Interfaces page |
| Shared Micronaut build convention plugins in `buildSrc`, `config/accepted-api-changes.json` for binary-compatibility checks, and AI-assistant guidance directories (`.agents`, `.clinerules`) in most repositories | each Architecture page |

## Configuration

- Preferred external configuration path is `micronaut.config.import`; the older bootstrap `ConfigurationClient` approach is retained but deprecated in both [micronaut-aws](../micronaut-aws/architecture.md) and [micronaut-discovery-client](../micronaut-discovery-client/architecture.md).
- Each part owns a property namespace: `aws.*`, `consul.client.*` / `eureka.client.*` / `vault.client.*` / `spring.cloud.config.*`, `kafka.*`, `micronaut.metrics.*`, `micronaut.otel.*` / `otel.*` / `tracing.*`, `micronaut.mcp.*`.
- Credentials are application-supplied: AWS `aws.access-key-id` and related keys, Consul ACL token, Vault `X-Vault-Token`, Kafka SASL settings, MCP `headers` or `McpClientHeadersProvider`. The libraries define no secrets of their own.

## Observability

- **Metrics:** `micronaut-micrometer` owns the composite `MeterRegistry`. Kafka and MCP contribute meters to it when it is on the classpath.
- **Tracing:** `micronaut-tracing` owns span creation; its annotations `@NewSpan`, `@ContinueSpan`, `@SpanTag` are shared by the OpenTelemetry and OpenTracing stacks.
- **Health:** `micronaut-kafka` (`kafka`, `kafkaStreams`), `micronaut-mcp` LangChain4j client (`mcp`) and optionally the discovery client contribute `HealthIndicator`s through `micronaut-management`.
- **Logging:** `micronaut-aws-cloudwatch-logging` is a Logback appender writing to CloudWatch Logs; `tracing-opentelemetry` can install an OTel Logback appender.

## Security

- `micronaut-mcp` validates `Origin` and `MCP-Protocol-Version` in `McpTransportSecurityFilter` before authentication; authentication itself comes from the host application's Micronaut security (not covered by these sources).
- Other parts do not define their own authentication layer in the pages read.
