---
title: Containers
summary: C4 level 2 - the six libraries grouped into cloud platform, messaging, observability and AI integration, with a diagram and table of every library-to-library relationship and its confidence.
order: 20
sources:
  - micronaut-aws/architecture.md
  - micronaut-aws/interfaces.md
  - micronaut-aws/components/aws-sdk.md
  - micronaut-discovery-client/architecture.md
  - micronaut-discovery-client/interfaces.md
  - micronaut-kafka/architecture.md
  - micronaut-kafka/interfaces.md
  - micronaut-kafka/components/configuration-and-observability.md
  - micronaut-micrometer/architecture.md
  - micronaut-micrometer/interfaces.md
  - micronaut-micrometer/components/registries.md
  - micronaut-micrometer/components/observation.md
  - micronaut-tracing/architecture.md
  - micronaut-tracing/interfaces.md
  - micronaut-tracing/components/opentelemetry-core.md
  - micronaut-tracing/components/opentelemetry-kafka.md
  - micronaut-tracing/components/opentelemetry-instrumentation.md
  - micronaut-mcp/architecture.md
  - micronaut-mcp/interfaces.md
  - micronaut-mcp/components/server.md
---

# Containers

## What a "container" means here

In C4 terms a container is something that runs. None of these parts runs on its own. Each is a **library repository** whose artifacts are linked into one host Micronaut application. At run time, every part lives in the same JVM and the parts talk through **in-process mechanisms**:

- Maven dependencies (often `compileOnly`, so the integration only turns on if the application adds the other library);
- beans and `@Requires` conditions;
- `BeanCreatedEventListener`s that wrap or replace another library's beans.

There are no network calls between parts. The [integration page](integration.md) describes each contract.

## The parts

| Part | Group | Maven group / version at the documented commit | Responsibility | Knowledge base |
|---|---|---|---|---|
| micronaut-aws | Cloud platform | `io.micronaut.aws` 5.1.1 | Lambda handlers, API Gateway/ALB proxy, custom runtime, SDK v2/v1 client beans, Secrets Manager / Parameter Store config import, Cloud Map discovery, CloudWatch Logs appender, `@FunctionClient` for Lambda, Alexa | [micronaut-aws](../micronaut-aws/index.md) |
| micronaut-discovery-client | Cloud platform | `io.micronaut.discovery` 5.2.0 | Registration and discovery with Consul or Eureka. Distributed config from Consul KV, Vault and Spring Cloud Config (`consul://`, `vault://`, `springcloud://`) | [micronaut-discovery-client](../micronaut-discovery-client/index.md) |
| micronaut-kafka | Messaging | `io.micronaut.kafka` 6.3.1 | `@KafkaListener` consumers, `@KafkaClient` producers, Kafka Streams, admin, health, metrics reporters, Brave tracing | [micronaut-kafka](../micronaut-kafka/index.md) |
| micronaut-micrometer | Observability | `io.micronaut.micrometer` 6.1.2 | Composite `MeterRegistry`, binders, `@Timed`/`@Counted`/`@Observed`, `/metrics` and `/prometheus`, 21 backend registry modules, Observation API | [micronaut-micrometer](../micronaut-micrometer/index.md) |
| micronaut-tracing | Observability | `io.micronaut.tracing` 8.3.0 | OpenTelemetry SDK and instrumentation (HTTP, gRPC, JDBC, R2DBC, Kafka, UCP, AWS SDK), Zipkin export, legacy OpenTracing with Jaeger or Brave | [micronaut-tracing](../micronaut-tracing/index.md) |
| micronaut-mcp | AI integration | `io.micronaut.mcp` 2.2.0 | MCP servers (HTTP `POST /mcp` or STDIO) from `@Tool`/`@Prompt`/`@Resource` beans. MCP Java SDK and LangChain4j client beans | [micronaut-mcp](../micronaut-mcp/index.md) |

The groups follow the functional domains in the user's description of the system. The sources record no team or deployment split: all six are published separately to Maven Central with the same Micronaut build conventions (see [Cross-cutting concerns](cross-cutting.md#build-and-release-conventions)).

## Container diagram

Solid edges are confirmed relationships. Dotted edges are inferred. Each edge points from the consumer to the provider.

```mermaid
flowchart LR
    subgraph platform["Cloud platform"]
        aws["micronaut-aws"]
        disc["micronaut-discovery-client"]
    end
    subgraph messaging["Messaging"]
        kafka["micronaut-kafka"]
    end
    subgraph obs["Observability"]
        mm["micronaut-micrometer"]
        tr["micronaut-tracing"]
    end
    subgraph ai["AI integration"]
        mcp["micronaut-mcp"]
    end

    aws -->|"R1 depends on micronaut-discovery-client"| disc
    kafka -->|"R2, R3 optional micrometer-core,<br/>registry-prometheus"| mm
    mm -->|"R4, R5 CloudWatch registry uses<br/>aws-sdk-v2, aws-ua"| aws
    tr -->|"R6 opentelemetry-kafka wraps<br/>Producer and Consumer beans"| kafka
    mm <-->|"R7 both wrap DataSource beans,<br/>listener ordering"| tr
    mm -.->|"R8 Tracer and Propagator beans"| tr
    tr -.->|"R9 instruments SdkClientBuilder beans"| aws
    kafka -.->|"R10 needs Brave Tracing bean"| tr
    mcp -.->|"R11 MeterRegistry for<br/>mcp.server.operation.duration"| mm
```

## Relationships

| # | Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|---|
| R1 | AWS config and discovery modules build on the discovery client | micronaut-aws (`aws-distributed-configuration`, `aws-service-discovery`) | micronaut-discovery-client | Maven package `io.micronaut.discovery:micronaut-discovery-client`, used for `ConfigurationClient` / `DiscoveryClient` APIs (listed together with `micronaut-discovery-core`) | confirmed | [micronaut-aws › Interfaces](../micronaut-aws/interfaces.md), [micronaut-discovery-client › Interfaces](../micronaut-discovery-client/interfaces.md) |
| R2 | Kafka client metrics go to Micrometer | micronaut-kafka (`kafka`, `kafka-streams`) | micronaut-micrometer | Optional (`compileOnly`) package `io.micronaut.micrometer:micronaut-micrometer-core`. `@RequiresMetrics` listeners add Kafka `metric.reporters` that forward to the `MeterRegistry`. Config sits under `micronaut.metrics.binders.kafka.*` | confirmed | [micronaut-kafka › Configuration and observability](../micronaut-kafka/components/configuration-and-observability.md#metrics), [micronaut-micrometer › Interfaces](../micronaut-micrometer/interfaces.md) |
| R3 | Kafka metric naming for Prometheus | micronaut-kafka | micronaut-micrometer | Optional package `io.micronaut.micrometer:micronaut-micrometer-registry-prometheus` ("Prometheus naming helpers", `PrometheusRegistryUtils`) | confirmed | [micronaut-kafka › Interfaces](../micronaut-kafka/interfaces.md) |
| R4 | CloudWatch meter registry uses AWS SDK beans | micronaut-micrometer (`micrometer-registry-cloudwatch`) | micronaut-aws | Package `io.micronaut.aws:micronaut-aws-sdk-v2`. `CloudWatchMeterRegistryFactory` extends `AwsClientFactory` and reuses micronaut-aws credential and region chains | confirmed | [micronaut-micrometer › Registries](../micronaut-micrometer/components/registries.md#cloudwatch), [micronaut-aws › AWS SDK integration](../micronaut-aws/components/aws-sdk.md) |
| R5 | CloudWatch registry sends the Micronaut User-Agent | micronaut-micrometer (`micrometer-registry-cloudwatch`) | micronaut-aws | Package `io.micronaut.aws:micronaut-aws-ua` (`GeneratedUserAgentProvider`, consumed by `AwsClientFactory`) | confirmed | [micronaut-micrometer › Interfaces](../micronaut-micrometer/interfaces.md), [micronaut-aws › AWS SDK integration](../micronaut-aws/components/aws-sdk.md) |
| R6 | OpenTelemetry tracing of Kafka clients | micronaut-tracing (`tracing-opentelemetry-kafka`) | micronaut-kafka | Package `io.micronaut.kafka:micronaut-kafka`. `Producer`/`Consumer` beans are wrapped in `MicronautOtelKafkaProducer`/`MicronautOtelKafkaConsumer`, or the Kafka `interceptor.classes` route is used. micronaut-kafka always obtains clients via `beanContext.createBean`, which is what makes bean wrapping effective | confirmed | [micronaut-tracing › Kafka instrumentation](../micronaut-tracing/components/opentelemetry-kafka.md), [micronaut-kafka › Configuration and observability](../micronaut-kafka/components/configuration-and-observability.md#tracing-brave) |
| R7 | Coexisting JDBC instrumentation | micronaut-micrometer (`micrometer-observation-datasource`) and micronaut-tracing (`tracing-opentelemetry-jdbc`) | each other | Both register a `BeanCreatedEventListener` for `DataSource`. Micrometer's listener uses order `HIGHEST_PRECEDENCE + 1` "because micronaut-tracing registers a `HIGHEST_PRECEDENCE` DataSource listener". The tracing KB gives its listener order as `HIGHEST_PRECEDENCE + 100`, so the two sides disagree. The resulting wrapping order is not determined from the sources | confirmed (with a documented discrepancy) | [micronaut-micrometer › Observation](../micronaut-micrometer/components/observation.md), [micronaut-tracing › OpenTelemetry instrumentation](../micronaut-tracing/components/opentelemetry-instrumentation.md) |
| R8 | Tracing handlers for Micrometer observations | micronaut-micrometer (`micrometer-observation`) | micronaut-tracing | Needs `io.micrometer.tracing.Tracer` and `Propagator` beans "supplied by the application (e.g. micronaut-tracing)". The micronaut-tracing KB documents only OpenTelemetry / OpenTracing / Brave `Tracer`s and no Micrometer Tracing bridge, so a provider is not established | inferred | [micronaut-micrometer › Interfaces](../micronaut-micrometer/interfaces.md), [micronaut-micrometer › Observation](../micronaut-micrometer/components/observation.md) |
| R9 | AWS SDK calls traced by OpenTelemetry | micronaut-tracing (`tracing-opentelemetry`, `xray/SdkClientBuilderListener`) | micronaut-aws (`aws-sdk-v2`) | The tracing listener adds an `AwsSdkTelemetry` execution interceptor "on every `SdkClientBuilder` bean creation". micronaut-aws exposes each client builder as a bean. Neither side names the other | inferred | [micronaut-tracing › OpenTelemetry core](../micronaut-tracing/components/opentelemetry-core.md#aws-integration), [micronaut-aws › AWS SDK integration](../micronaut-aws/components/aws-sdk.md) |
| R10 | Brave tracing of Kafka clients | micronaut-kafka (`tracing/brave`) | micronaut-tracing (`tracing-brave`) | `BraveKafkaTracingFactory` requires a Brave `Tracing` bean. `tracing-brave` is the documented producer of a Brave `Tracing` bean. Neither side names the other | inferred | [micronaut-kafka › Configuration and observability](../micronaut-kafka/components/configuration-and-observability.md#tracing-brave), [micronaut-tracing › Interfaces](../micronaut-tracing/interfaces.md) |
| R11 | MCP server metrics | micronaut-mcp (`micronaut-mcp-server-java-sdk`) | micronaut-micrometer | `MicrometerMcpServerObserver` is active when a `MeterRegistry` bean exists. micronaut-mcp depends only on `io.micrometer:micrometer-core`. micronaut-micrometer-core is the part that creates the primary `CompositeMeterRegistry` | inferred | [micronaut-mcp › Interfaces](../micronaut-mcp/interfaces.md), [micronaut-micrometer › Architecture](../micronaut-micrometer/architecture.md) |

**Totals:** 7 confirmed (R1–R7), 4 inferred (R8–R11).

## Relationships that do not exist (as far as the sources show)

- **micronaut-discovery-client** depends on none of the other five. Its only in-system link is R1, where it is the provider.
- **micronaut-mcp** is the most self-contained part. Apart from the inferred metrics link (R11), it shares only the Micronaut platform libraries and the `micronaut-management` health endpoint convention.
- micronaut-tracing's HTTP filters (`tracing-opentelemetry-http`) and micronaut-micrometer's observation HTTP filters (`micrometer-observation-http`) both instrument HTTP requests in the same application. Neither source documents any coordination between them.
- micronaut-kafka offers a `KafkaConsumerProcessingObserver` hook "that an observability module can implement". No implementation exists in micronaut-kafka, and micronaut-tracing and micronaut-micrometer do not mention one.

See [Integration › Unmatched interfaces](integration.md#unmatched-interfaces) for the full list.
