---
title: Integration contracts
summary: Contracts between the parts - shared libraries, HTTP endpoints, external protocols and config conventions, with provider and consumers, ending with the unmatched interfaces.
order: 30
sources:
  - micronaut-aws/interfaces.md
  - micronaut-discovery-client/interfaces.md
  - micronaut-kafka/interfaces.md
  - micronaut-micrometer/interfaces.md
  - micronaut-tracing/interfaces.md
  - micronaut-mcp/interfaces.md
---

# Integration contracts

None of the six parts exposes topics, queues, gRPC or shared databases to each other. The contracts between them are **Maven package dependencies**; everything else is the interface each part offers to applications and external systems.

## Shared libraries (part to part)

| Package | Provider | Consumers | Nature | Confidence |
|---|---|---|---|---|
| `io.micronaut.micrometer:micronaut-micrometer-core` | [micronaut-micrometer](../micronaut-micrometer/interfaces.md) | [micronaut-kafka](../micronaut-kafka/interfaces.md) (optional, metrics binders), [micronaut-mcp](../micronaut-mcp/interfaces.md) (optional, `mcp.server.operation.duration`) | `compileOnly`; the application must add Micrometer itself | confirmed |
| `io.micronaut.kafka:micronaut-kafka` | [micronaut-kafka](../micronaut-kafka/interfaces.md) | [micronaut-tracing](../micronaut-tracing/interfaces.md) (`tracing-opentelemetry-kafka`) | Instrumentation of Kafka producers/consumers | confirmed |
| `io.zipkin.brave:brave-instrumentation-kafka-clients` | external (Brave) | micronaut-kafka (optional) | Pairs with `micronaut-tracing-brave` by convention; wiring not read | inferred |

## HTTP endpoints provided to outside callers

| Endpoint | Provider | Callers | Notes |
|---|---|---|---|
| `POST /alexa` | micronaut-aws (`SkillController`, `aws-alexa-httpserver`) | Alexa service | Path configurable; see [aws › Alexa](../micronaut-aws/components/alexa.md) |
| `POST /mcp` | micronaut-mcp (`McpController`) | MCP clients and AI agents | Path `micronaut.mcp.server.endpoint`; JSON-RPC 2.0; Origin and `MCP-Protocol-Version` validated; see [mcp › Server](../micronaut-mcp/components/server.md) |
| `GET /metrics`, `GET /metrics/{name}` | micronaut-micrometer (`MetricsEndpoint`) | operators | Management endpoint; prefix depends on `endpoints` config |
| `GET /prometheus` | micronaut-micrometer (`PrometheusEndpoint`) | Prometheus scrapers | From `micrometer-registry-prometheus` |

No other part in this system calls these endpoints. The Lambda handler classes (`ApiGatewayProxyRequestEventFunction`, `APIGatewayV2HTTPEventFunction`, `ApplicationLoadBalancerFunction`, `AlexaFunction`, `MicronautLambdaRuntime`) are entry points for AWS, not HTTP endpoints.

## External protocols consumed

| Protocol / service | Consumer | Details |
|---|---|---|
| AWS Lambda Runtime API | micronaut-aws | `AWS_LAMBDA_RUNTIME_API`, `/2018-06-01/runtime/invocation/next` |
| AWS SDK v2 services | micronaut-aws | S3, DynamoDB, SQS, SNS, SES, API Gateway Management, Lambda Invoke, Secrets Manager, SSM, Cloud Map, CloudWatch Logs |
| Consul `/v1`, Eureka `/eureka`, Vault KV v1/v2, Spring Cloud Config | micronaut-discovery-client | [discovery-client › Interfaces](../micronaut-discovery-client/interfaces.md) |
| Kafka protocol (`kafka.bootstrap.servers`) | micronaut-kafka | Topic names are defined by the application |
| Zipkin HTTP, Jaeger, OTLP and other OTel exporters | micronaut-tracing | `tracing.zipkin.*`, `tracing.jaeger.*`, `otel.*` |
| Micrometer backends | micronaut-micrometer | `micronaut.metrics.export.<name>.*` |
| MCP Streamable HTTP and stdio | micronaut-mcp (clients) | `micronaut.mcp.client.http.<name>.url`, `.stdio.<name>.command` |

## Configuration conventions shared across parts

| Convention | Used by | Detail |
|---|---|---|
| `micronaut.config.import` | micronaut-aws (Secrets Manager, Parameter Store), micronaut-discovery-client (`consul://`, `vault://`, `springcloud://`) | Preferred over the deprecated bootstrap `ConfigurationClient`; both parts log a deprecation warning for the legacy path |
| `micronaut.metrics.*` | micronaut-micrometer, micronaut-kafka (`micronaut.metrics.binders.kafka.*`), micronaut-mcp (`micronaut.mcp.server.metrics.enabled`) | Binder toggles live under micronaut-micrometer's namespace |
| `micronaut.application.name` | micronaut-discovery-client, micronaut-tracing (used as `otel.service.name`) | Identity of the app |
| `endpoints.health.*` / `HealthIndicator` | micronaut-kafka (`kafka`, `kafkaStreams`), micronaut-mcp (`mcp`), discovery-client (optional) | Via `micronaut-management` |

## Unmatched interfaces

**Consumed, no provider in this system (external):**

- micronaut-aws: `com.amazon.alexa:ask-sdk`, `com.amazonaws:aws-lambda-java-events`, `software.amazon.awssdk:bom`, the AWS services listed above, `io.micronaut.serde:micronaut-serde-api`, `io.micronaut.servlet:micronaut-servlet-core`, `io.micronaut:micronaut-http-server`.
- micronaut-discovery-client: services `consul`, `eureka`, `vault`, `spring-cloud-config-server`; packages `micronaut-json-core`, `micronaut-reactor`, `micronaut-validation`, `micronaut-discovery-core`, `micronaut-http-client-core`, `micronaut-retry`.
- micronaut-kafka: `org.apache.kafka:kafka-clients`, `kafka-streams`, service "Kafka cluster", `jackson-core`, `micronaut-serde-api`, `brave-instrumentation-kafka-clients`.
- micronaut-mcp: `io.modelcontextprotocol.sdk:mcp-core`, `dev.langchain4j:langchain4j-mcp`, `micronaut-core-reactive`, `micronaut-json-core`, json-schema utils/validation, `micronaut-serde-api`, `micronaut-validation`, `micronaut-management`.
- micronaut-micrometer: `io.micrometer:*`, `datasource-micrometer`, `micronaut-reactor`, `micronaut-management`.
- micronaut-tracing: OpenTelemetry, Brave, Jaeger and OpenTracing packages, services Zipkin and Jaeger, `micronaut-http-client`, `micronaut-reactor`, `micronaut-jdbc`, `micronaut-r2dbc-core`.

Many of these (serde, reactor, validation, management, servlet, sql, r2dbc, json-schema) are provided by other Micronaut knowledge bases that are outside this system.

**Provided, no consumer in this system:** all `micronaut-aws` artifacts and `POST /alexa`; `micronaut-discovery-client` and its BOM; `micronaut-kafka-streams`; all `micronaut-mcp` artifacts and `POST /mcp`; the micrometer annotation, observation, observation-http, observation-datasource, cloudwatch, datadog, otlp and prometheus registry artifacts and the three endpoints; all `micronaut-tracing` artifacts. Their consumers are applications.

**Inferred only (no matching declared interface):** see the `inferred` rows in [Containers](containers.md).
