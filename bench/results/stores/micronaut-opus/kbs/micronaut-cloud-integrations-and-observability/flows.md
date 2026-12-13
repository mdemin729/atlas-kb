---
title: Cross-part flows
summary: Sequence diagrams spanning several libraries - traced and metered Kafka messaging, metrics to CloudWatch via micronaut-aws, traced AWS SDK calls, metered MCP tool calls, multi-provider config import.
order: 40
sources:
  - micronaut-kafka/flows.md
  - micronaut-kafka/components/configuration-and-observability.md
  - micronaut-tracing/flows.md
  - micronaut-tracing/components/opentelemetry-kafka.md
  - micronaut-tracing/components/opentelemetry-core.md
  - micronaut-micrometer/flows.md
  - micronaut-micrometer/components/registries.md
  - micronaut-aws/components/aws-sdk.md
  - micronaut-aws/components/distributed-configuration.md
  - micronaut-discovery-client/components/distributed-configuration.md
  - micronaut-mcp/flows.md
  - micronaut-mcp/components/server.md
---

# Cross-part flows

Each part's own runtime flows are documented in its knowledge base:

- [micronaut-aws › Runtime flows](../micronaut-aws/flows.md)
- [micronaut-discovery-client › Runtime flows](../micronaut-discovery-client/flows.md)
- [micronaut-kafka › Runtime flows](../micronaut-kafka/flows.md)
- [micronaut-micrometer › Runtime flows](../micronaut-micrometer/flows.md)
- [micronaut-tracing › Runtime flows](../micronaut-tracing/flows.md)
- [micronaut-mcp › Runtime flows](../micronaut-mcp/flows.md)

This page covers only scenarios where **two or more parts act in the same request or startup sequence**. All of them run inside one host application. A flow is only as certain as the relationships it uses, and the confidence is given for each one.

## 1. Kafka send and receive, with tracing and metrics

Parts involved: micronaut-kafka, micronaut-tracing (R6, confirmed), micronaut-micrometer (R2, confirmed).

Each library describes its own half of this flow. micronaut-kafka obtains every `Producer` through `beanContext.createBean` ([Kafka › Runtime flows §4](../micronaut-kafka/flows.md)). micronaut-tracing replaces each created `Producer`/`Consumer` bean with a tracing wrapper ([Kafka instrumentation](../micronaut-tracing/components/opentelemetry-kafka.md)). micronaut-kafka's metrics listener reacts to the producer *configuration* bean being created and adds a Micrometer-backed `metric.reporters` entry ([Configuration and observability › Metrics](../micronaut-kafka/components/configuration-and-observability.md#metrics)).

```mermaid
sequenceDiagram
    participant caller as Application code
    participant adv as KafkaClientIntroductionAdvice
    participant ctx as BeanContext
    participant km as KafkaProducerMetrics
    participant otel as KafkaTelemetryProducerTracingInstrumentation
    participant wp as MicronautOtelKafkaProducer
    participant broker as Kafka broker
    participant wc as MicronautOtelKafkaConsumer
    participant cs as ConsumerState poll loop
    participant listener as KafkaListener bean
    participant mr as MeterRegistry
    caller->>adv: call KafkaClient interface method
    adv->>ctx: resolve kafka.producers config
    ctx->>km: BeanCreatedEvent for producer configuration
    km-->>ctx: add ProducerKafkaMetricsReporter to metric.reporters
    adv->>ctx: createBean Producer
    ctx->>otel: BeanCreatedEvent for Producer
    otel-->>ctx: replace with MicronautOtelKafkaProducer
    adv->>wp: send ProducerRecord
    wp->>wp: start producer span, inject context into headers
    wp->>broker: send record
    broker-->>wp: RecordMetadata, span ended in callback
    Note over mr: Kafka client reporters forward client metrics to the MeterRegistry
    cs->>wc: poll
    wc->>broker: poll
    broker-->>wc: records
    wc->>wc: per record start and end process span, parent from headers
    wc-->>cs: records
    cs->>listener: invoke Topic method
```

Walkthrough:

1. On the first call, `KafkaClientIntroductionAdvice` resolves the `kafka.producers.<id>` configuration. When that configuration bean is created, `KafkaProducerMetrics` (active only with `@RequiresMetrics`, that is, with micronaut-micrometer-core and a `MeterRegistry`) adds `ProducerKafkaMetricsReporter` unless `metric.reporters` is already set.
2. The advice calls `createBean(Producer, ...)`. micronaut-tracing's `BeanCreatedEventListener` swaps in `MicronautOtelKafkaProducer`, unless `otel.instrumentation.kafka.wrapper=false` is set.
3. `send` starts a producer span and injects the trace context into record headers through the global `TextMapPropagator`. The span is ended once synchronously and again in the send callback.
4. On the consumer side, the same wrapping applies to `Consumer` beans. The process span is started and ended immediately on `poll`, so it **does not cover** the `@KafkaListener` method's processing time ([Kafka instrumentation › Consumer path](../micronaut-tracing/components/opentelemetry-kafka.md#consumer-path)).
5. Kafka client metrics reach the composite `MeterRegistry` and leave through whichever registry modules are present (see flow 2, or a Prometheus scrape in [micronaut-micrometer › Runtime flows](../micronaut-micrometer/flows.md)).

Alternative: with the legacy stack, micronaut-kafka's own `BraveKafkaTracingFactory` wraps clients with Brave `KafkaTracing` instead. The Brave `Tracing` bean is presumably supplied by `micronaut-tracing-brave` (R10, inferred). Whether both the OTel wrapper and the Brave wrapper can apply to the same client is not determined from the sources.

## 2. Metrics pushed to Amazon CloudWatch

Parts involved: micronaut-micrometer, micronaut-aws (R4, R5, confirmed). Optional metric sources: micronaut-kafka (R2), micronaut-mcp (R11, inferred).

```mermaid
sequenceDiagram
    participant ctx as Micronaut BeanContext
    participant cwf as CloudWatchMeterRegistryFactory
    participant chain as micronaut-aws credential and region chains
    participant ua as GeneratedUserAgentProvider
    participant mrf as MeterRegistryFactory
    participant comp as CompositeMeterRegistry
    participant src as Metric sources
    participant cw as Amazon CloudWatch
    ctx->>cwf: create CloudWatchAsyncClient (extends AwsClientFactory)
    cwf->>chain: resolve credentials and region
    cwf->>ua: append micronaut user agent suffix
    cwf-->>ctx: CloudWatchMeterRegistry using async client
    ctx->>mrf: collect MeterRegistry beans
    mrf-->>ctx: primary CompositeMeterRegistry including CloudWatch registry
    src->>comp: record meters - binders, http.server.requests, Kafka reporters, mcp.server.operation.duration
    comp->>cw: Micrometer CloudWatch registry publishes on its step
```

Walkthrough:

1. `micrometer-registry-cloudwatch`'s `CloudWatchMeterRegistryFactory` extends micronaut-aws's `AwsClientFactory`. Credentials and region therefore come from micronaut-aws's chains (`aws.access-key-id`, `aws.region`, ... before the SDK defaults), and the client gets micronaut-aws's User-Agent suffix ([Registries › CloudWatch](../micronaut-micrometer/components/registries.md#cloudwatch), [micronaut-aws › AWS SDK integration](../micronaut-aws/components/aws-sdk.md)).
2. The registry uses the **async** client, which requires an `SdkAsyncHttpClient` bean. micronaut-aws selects that HTTP client implementation. The namespace defaults to `micronaut` when `cloudwatch.namespace` is not set.
3. `MeterRegistryFactory` adds the CloudWatch registry to the primary `CompositeMeterRegistry`. Every part that writes to `MeterRegistry` is then exported to CloudWatch, with no change in that part.
4. Publishing is done by the Micrometer library. The exact publish schedule is Micrometer behaviour and is not documented in the sources.

## 3. A traced AWS SDK call

Parts involved: micronaut-tracing, micronaut-aws (R9, **inferred**).

```mermaid
sequenceDiagram
    participant ctx as Micronaut BeanContext
    participant fac as AwsClientFactory subclass
    participant lst as SdkClientBuilderListener
    participant app as Application bean
    participant client as SDK client
    participant awsapi as AWS service API
    ctx->>fac: create XxxClientBuilder bean
    ctx->>lst: BeanCreatedEvent for SdkClientBuilder
    lst-->>ctx: builder with AwsSdkTelemetry execution interceptor
    ctx->>fac: build client from builder
    app->>client: SDK operation
    client->>client: execution interceptor starts client span
    client->>awsapi: HTTPS request
    awsapi-->>client: response, span ended
```

micronaut-aws exposes each SDK client **builder** as a bean so that applications can customise it with a `BeanCreatedEventListener` ([AWS SDK integration](../micronaut-aws/components/aws-sdk.md)). micronaut-tracing ships exactly such a listener, `SdkClientBuilderListener`, active when `opentelemetry-aws-sdk-2.2` and `software.amazon.awssdk:sdk-core` are on the classpath ([OpenTelemetry core › AWS integration](../micronaut-tracing/components/opentelemetry-core.md#aws-integration)). The match relies on the bean type and neither source mentions the other, so this flow is inferred. Optionally, `AwsXrayIdGeneratorFactory` makes span ids X-Ray compatible.

Not connected: micronaut-aws's Lambda handlers put the X-Ray trace id (`_X_AMZN_TRACE_ID`) into the MDC as `AWS-XRAY-TRACE-ID` ([Lambda handlers](../micronaut-aws/components/lambda-handlers.md)). The sources do not say that micronaut-tracing reads that id to continue the Lambda trace.

## 4. An MCP tool call that is metered

Parts involved: micronaut-mcp, micronaut-micrometer (R11, **inferred**).

```mermaid
sequenceDiagram
    participant host as MCP host
    participant ctl as McpController
    participant sdk as McpStatelessSyncServer
    participant regy as AbstractMcpMethodRegistry
    participant obs as MicrometerMcpServerObserver
    participant tool as Tool method bean
    participant mr as MeterRegistry
    participant prom as Prometheus scraper
    host->>ctl: POST /mcp tools/call
    ctl->>sdk: dispatch JSON-RPC request
    sdk->>regy: invoke tool
    regy->>obs: start observation
    regy->>tool: call method with bound arguments
    tool-->>regy: result
    regy->>obs: stop observation
    obs->>mr: record mcp.server.operation.duration
    regy-->>sdk: CallToolResult
    sdk-->>ctl: JSON-RPC response
    ctl-->>host: application/json or text/event-stream
    prom->>mr: GET /prometheus
```

`AbstractMcpMethodRegistry` wraps each primitive call in observations from all `McpServerObserver` beans. The bundled `MicrometerMcpServerObserver` records the timer `mcp.server.operation.duration` with tags `mcp.method.name`, `mcp.primitive.name` and `error.type` ([MCP server › Observability](../micronaut-mcp/components/server.md#observability)). The observer needs a `MeterRegistry` bean. In this system that bean is created by micronaut-micrometer-core's composite registry, which is also what serves `GET /metrics` and, with the Prometheus registry module, `GET /prometheus` ([micronaut-micrometer › Interfaces](../micronaut-micrometer/interfaces.md)). micronaut-mcp's own KB names only `io.micrometer:micrometer-core`, not micronaut-micrometer, so the link is inferred.

## 5. Startup: configuration from several providers

Parts involved: micronaut-discovery-client and micronaut-aws. They do **not** call each other here. They are parallel implementations of the same Micronaut `micronaut.config.import` mechanism, and an application may use both at once. Both register `PropertySourceImporter`s through `META-INF/services` and build a short-lived, isolated child `ApplicationContext` per import ([discovery-client › Distributed configuration](../micronaut-discovery-client/components/distributed-configuration.md), [micronaut-aws › Distributed configuration](../micronaut-aws/components/distributed-configuration.md)).

```mermaid
sequenceDiagram
    participant env as Micronaut Environment
    participant ci as ConsulPropertySourceImporter
    participant vi as VaultPropertySourceImporter
    participant smi as SecretsManagerPropertySourceImporter
    participant psi as ParameterStorePropertySourceImporter
    participant consul as Consul KV
    participant vault as Vault
    participant sm as AWS Secrets Manager
    participant ssm as AWS Parameter Store
    env->>ci: import consul URI
    ci->>consul: GET /v1/kv/key in child context
    consul-->>ci: values
    env->>vi: import vault URI
    vi->>vault: GET /v1/backend/data/key
    vault-->>vi: secrets
    env->>smi: import aws-secretsmanager path
    smi->>sm: ListSecrets and GetSecretValue in child context
    sm-->>smi: JSON secrets
    env->>psi: import parameterstore path
    psi->>ssm: GetParametersByPath
    ssm-->>psi: parameters
    Note over env: each importer returns property sources merged into the main environment
```

How property sources from the two libraries rank against each other is not documented in either source. micronaut-aws places its import sources at `EnvironmentPropertySource.POSITION + 300`. The discovery-client KB gives no comparable number. After configuration, registration happens per provider. Consul or Eureka registration comes from micronaut-discovery-client, and Cloud Map registration comes from micronaut-aws `aws-service-discovery`, which uses the discovery-client artifact (R1).
