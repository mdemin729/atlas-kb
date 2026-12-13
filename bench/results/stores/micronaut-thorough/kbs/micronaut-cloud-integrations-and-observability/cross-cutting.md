---
title: Cross-cutting conventions
summary: Conventions shared by the six parts - opt-in activation by classpath and properties, config prefixes, health and metrics exposure, build tooling, native image, and the deprecated bootstrap config path.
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

## Activation: classpath and properties

Every part is opt-in and gated by `@Requires`.

| Part | Mechanism | Examples |
|---|---|---|
| micronaut-aws | SDK libraries are `compileOnly`; the factory activates when the client library is on the classpath | `aws.services.*` endpoint overrides ([aws › Architecture](../micronaut-aws/architecture.md)) |
| micronaut-discovery-client | Beans exist only when properties exist | `consul.client.*`, `eureka.client.*`, `vault.client.*`, `spring.cloud.config.enabled` ([discovery-client › Architecture](../micronaut-discovery-client/architecture.md)) |
| micronaut-kafka | `enabled` flags for admin, health, metrics, Streams and the whole module | `kafka.health.*`, `kafka.admin.enabled` ([kafka › Architecture](../micronaut-kafka/architecture.md)) |
| micronaut-micrometer | `@RequiresMetrics`; `micronaut.metrics.enabled`, `.binders.<x>.enabled`, `.export.<x>.enabled` | [micrometer › Architecture](../micronaut-micrometer/architecture.md) |
| micronaut-tracing | `@Requires(classes/beans/property)` and `missingBeans`; user beans win | `otel.*`, `tracing.zipkin.*`, `tracing.jaeger.*` ([tracing › Architecture](../micronaut-tracing/architecture.md)) |
| micronaut-mcp | `micronaut.mcp.server.enabled`, `.transport`, `.reactive`; `micronaut.mcp.client.*` | [mcp › Architecture](../micronaut-mcp/architecture.md) |

## Configuration prefixes

| Prefix | Part |
|---|---|
| `aws.*`, `alexa.*` | micronaut-aws |
| `consul.client.*`, `eureka.client.*`, `vault.client.*`, `spring.cloud.config.*` | micronaut-discovery-client |
| `kafka.*` | micronaut-kafka |
| `micronaut.metrics.*`, `micrometer.observation*` | micronaut-micrometer |
| `micronaut.otel.*`, `otel.*`, `tracing.*` | micronaut-tracing |
| `micronaut.mcp.*`, `endpoints.health.mcp.*` | micronaut-mcp |

The prefixes do not collide in the sources read. Kafka's metrics binder lives under micrometer's namespace (`micronaut.metrics.binders.kafka.*`).

## Config import and the deprecated bootstrap path

micronaut-aws and micronaut-discovery-client both prefer `micronaut.config.import` and keep an older bootstrap-context `ConfigurationClient` path that logs a deprecation warning (`LegacyConfigClientDeprecationLogger`, `LegacyConfigurationClientDeprecationLogger`).

## Observability exposure

- Health: `kafka` and `kafkaStreams` indicators (micronaut-kafka), `mcp` indicator (LangChain4j client in micronaut-mcp), optional health indicators in discovery-client; all depend on `micronaut-management`.
- Metrics: micronaut-micrometer is the single metrics hub; kafka and mcp feed it ([Flows](flows.md)).
- Tracing: micronaut-tracing offers the OpenTelemetry and OpenTracing stacks; `micronaut.application.name` becomes `otel.service.name`.
- Logs: micronaut-aws ships a CloudWatch Logs Logback appender; micronaut-tracing can install an OTel Logback appender. No page links them.

## Build, release and native image

- All six use the shared Micronaut build plugins and convention plugins in `buildSrc`, a version catalog, a BOM module and `config/accepted-api-changes.json` for binary compatibility checks.
- GraalVM native image is supported or tested in every part (compile-time DI/AOP, `@TypeHint`, native-image metadata, GraalVM CI workflows).
- Each repository carries `.agents` / `.clinerules` guidance for AI assistants that is not part of the product.
- Versions: aws 5.1.1, discovery-client 5.2.0, kafka 6.3.1, micrometer 6.1.2, mcp 2.2.0; micronaut-tracing's version is not stated on the pages read. Kafka and MCP target Micronaut 5.2.
- Dependency catalogs cross-reference each other: micrometer imports the `aws` catalog and tracing imports the `kafka` catalog ([micrometer › Development](../micronaut-micrometer/development.md), [tracing › Architecture](../micronaut-tracing/architecture.md)).
