---
title: Cross-cutting concerns
summary: Conventions shared by all six libraries - classpath and property activation, config import, secrets, health indicators, metrics and trace propagation, GraalVM support, build, BOM and versions.
order: 50
sources:
  - micronaut-aws/architecture.md
  - micronaut-aws/interfaces.md
  - micronaut-discovery-client/architecture.md
  - micronaut-discovery-client/interfaces.md
  - micronaut-kafka/architecture.md
  - micronaut-kafka/components/configuration-and-observability.md
  - micronaut-micrometer/architecture.md
  - micronaut-micrometer/interfaces.md
  - micronaut-micrometer/components/observation.md
  - micronaut-tracing/architecture.md
  - micronaut-tracing/interfaces.md
  - micronaut-mcp/architecture.md
  - micronaut-mcp/interfaces.md
---

# Cross-cutting concerns

The six parts are maintained separately, but they follow the same Micronaut conventions. Knowing these conventions explains most of their behaviour when they are combined in one application.

## Activation: add a jar, then switch off by property

Every part turns features on through Micronaut `@Requires` conditions on classpath, beans and properties. Integrations with other libraries are usually `compileOnly`, so they only take effect when the application adds the other library.

| Part | Default stance | Master switches and gates | Evidence |
|---|---|---|---|
| micronaut-aws | Many features are inert by default. EC2-only beans need `Environment.AMAZON_EC2` | Parameter Store and Cloud Map default to `enabled=false`. SDK service client beans exist only if the app adds that SDK module. `aws.ua.enabled` | [micronaut-aws › Architecture](../micronaut-aws/architecture.md#bean-driven-conditional-activation) |
| micronaut-discovery-client | Nothing happens unless the provider prefix is configured | `consul.client.*` (`@RequiresConsul`), `eureka.client.*`, `vault.client`, `spring.cloud.config.enabled=true` | [discovery-client › Architecture](../micronaut-discovery-client/architecture.md#configuration-driven-activation) |
| micronaut-kafka | Needs some `kafka` configuration | `kafka.enabled=false` disables the package. Micrometer, Brave and management integrations are `compileOnly` | [micronaut-kafka › Architecture](../micronaut-kafka/architecture.md#opt-in-activation-and-optional-integrations) |
| micronaut-micrometer | On when the jar is present | `micronaut.metrics.enabled`, `micronaut.metrics.binders.<name>.enabled`, `micronaut.metrics.export.<backend>.enabled` | [micronaut-micrometer › Architecture](../micronaut-micrometer/architecture.md#everything-is-conditional-on-the-classpath-and-configuration) |
| micronaut-tracing | OpenTelemetry is on when the jar is present, but exporters default to `none`. Legacy Jaeger/Brave are off until enabled | `micronaut.otel.enabled`, `otel.instrumentation.<x>.enabled`, `otel.traces.exporter`, `tracing.jaeger.enabled`, `tracing.zipkin.enabled` | [micronaut-tracing › Architecture](../micronaut-tracing/architecture.md#activation-by-classpath-and-configuration-not-code) |
| micronaut-mcp | No server unless `micronaut.mcp.server.transport` is set | `micronaut.mcp.server.enabled`, `micronaut.mcp.client.enabled`, `micronaut.mcp.server.metrics.enabled` | [micronaut-mcp › Architecture](../micronaut-mcp/architecture.md#one-server-flavour-chosen-from-two-properties) |

One consequence for the integration: a cross-part link such as Kafka metrics (R2), MCP metrics (R11) or Kafka tracing (R6) appears **only when both jars are present** and neither side has switched it off. The [Containers](containers.md#relationships) page lists the switches for each link.

## Configuration

### Distributed configuration via `micronaut.config.import`

Two parts implement Micronaut's config-import mechanism. Both add `PropertySourceImporter`s through `META-INF/services/io.micronaut.context.env.PropertySourceImporter`, and both build an isolated child `ApplicationContext` per import. Both also keep a deprecated bootstrap `ConfigurationClient` path that logs a deprecation warning.

| Provider id / scheme | Backend | Part |
|---|---|---|
| `consul://` | Consul KV | micronaut-discovery-client |
| `vault://` | HashiCorp Vault KV v1/v2 | micronaut-discovery-client |
| `springcloud://` | Spring Cloud Config Server | micronaut-discovery-client |
| `parameterstore` | AWS Systems Manager Parameter Store (default root `/config/`) | micronaut-aws |
| `aws-secretsmanager` | AWS Secrets Manager (default prefix `/config/`) | micronaut-aws |

Details: [discovery-client › Distributed configuration](../micronaut-discovery-client/components/distributed-configuration.md), [micronaut-aws › Distributed configuration](../micronaut-aws/components/distributed-configuration.md). Both use `micronaut.application.name` as the service id in configuration paths and registrations.

### Configuration namespaces

| Prefix | Owner |
|---|---|
| `aws.*`, `alexa.*`, `micronaut.application.ec2.metadata.*` | micronaut-aws |
| `consul.client.*`, `eureka.client.*`, `vault.client.*`, `spring.cloud.config.*`, `micronaut.config-client.*` | micronaut-discovery-client |
| `kafka.*`, `micronaut.executors.consumer` | micronaut-kafka |
| `micronaut.metrics.*`, `micrometer.observation.*` | micronaut-micrometer (micronaut-kafka also reads `micronaut.metrics.binders.kafka.*`) |
| `micronaut.otel.*`, `otel.*`, `tracing.*` | micronaut-tracing |
| `micronaut.mcp.*`, `endpoints.health.mcp.*` | micronaut-mcp |

## Secrets and authentication

None of the parts defines its own authentication scheme. The only secrets are credentials the application passes to external systems:

- micronaut-aws: `aws.access-key-id` / `aws.secret-access-key` / `aws.session-token`, read before the SDK default chains. These chains are reused by micronaut-micrometer's CloudWatch registry (R4). Alexa requests are verified by signature and timestamp.
- micronaut-discovery-client: `consul.client.acl-token` (sent as `X-Consul-Token`), `vault.client.token` (`X-Vault-Token`), `spring.cloud.config.password` (Basic auth).
- micronaut-kafka: SASL/SSL settings are ordinary Kafka properties under `kafka.*`.
- micronaut-micrometer: backend API keys under `micronaut.metrics.export.<backend>.*`, Pushgateway basic-auth password.
- micronaut-tracing: reads no secrets directly.
- micronaut-mcp: client `headers`, or forwarding of the caller's `Authorization` header (`propagate-authorization`). The server checks Origin and `MCP-Protocol-Version` (`micronaut.mcp.server.transport-security.*`).

micronaut-aws can optionally use `micronaut-security` (`compileOnly`, `MicronautLambdaAuthenticationFetcher`) ([Interfaces](../micronaut-aws/interfaces.md)).

## Observability

### Health

Health indicators from four parts all appear on the host application's `/health` endpoint. That endpoint comes from `micronaut-management`, which every part declares as optional:

| Indicator id | Part | Checks |
|---|---|---|
| `consul`, `eureka` | micronaut-discovery-client | Consul leader status / Eureka apps |
| `kafka` | micronaut-kafka | `describeCluster` and replica settings, or connectivity only in restricted mode |
| `kafkaStreams` | micronaut-kafka | One entry per stream `application.id` |
| `mcp` | micronaut-mcp (LangChain4j client) | Pings each MCP connection. Any failure → DOWN (HTTP 503) |

micronaut-micrometer and micronaut-tracing contribute no health indicators according to their sources.

### Metrics

micronaut-micrometer owns the metrics pipeline: one primary `CompositeMeterRegistry` that fans out to every registry module on the classpath ([Architecture](../micronaut-micrometer/architecture.md#one-composite-registry-fans-out-to-all-backends)). Other parts feed it: micronaut-kafka through Kafka `metric.reporters` (R2), and micronaut-mcp through `mcp.server.operation.duration` (R11, inferred). micronaut-tracing's `tracing-opentelemetry-ucp` and `KafkaTelemetry.metricConfigProperties()` produce **OpenTelemetry** metrics, not Micrometer metrics. The sources describe no bridge between the two metric APIs.

### Trace context propagation

micronaut-tracing owns span creation and propagation through Micronaut `PropagatedContext` and the Reactor context. Trace context crosses process boundaries in HTTP, gRPC and Kafka headers ([micronaut-tracing › Architecture](../micronaut-tracing/architecture.md#context-propagation-through-micronaut-propagatedcontext)). Related behaviour in other parts:

- micronaut-kafka has its own Brave integration that wraps clients when a Brave `Tracing` bean exists (R10).
- micronaut-micrometer's Observation API can create spans only if `io.micrometer.tracing.Tracer` beans exist. No part in this system is documented as providing them (R8).
- micronaut-aws writes the Lambda X-Ray trace id into the MDC (`AWS-XRAY-TRACE-ID`). micronaut-tracing offers an X-Ray id generator and AWS SDK instrumentation (R9). The sources do not connect the Lambda trace id with OpenTelemetry context.
- micronaut-tracing (`OpenTelemetryServerFilter` / `ClientFilter`) and micronaut-micrometer (`ObservationServerFilter` / `ClientFilter`) can both instrument the same HTTP exchange. Neither source describes coordination. micronaut-micrometer only de-duplicates against its *own* older meter filters (`WebMetricsServerCondition`).

## Build and release conventions

| Convention | Shared by | Evidence |
|---|---|---|
| Gradle multi-project with Micronaut build plugins and `buildSrc` convention plugins (`io.micronaut.build.internal.<project>-*`) | all six | each architecture page |
| Artifact id = `micronaut-` + project directory (`useStandardizedProjectNames`) | stated for aws, kafka, tracing, discovery-client. micrometer and mcp artifact names fit the same pattern | architecture pages |
| A `*-bom` artifact per repository | all six | interfaces / architecture pages |
| Built on JDK 25; GraalVM native-image support (`@TypeHint`, native-image metadata, native tests) | all six | index and architecture pages |
| Multi-language doc test suites (Java, Groovy, Kotlin, Python) | discovery-client, kafka, micrometer, tracing, mcp | index and architecture pages |
| Testcontainers-based integration tests (LocalStack, Consul/Vault, Kafka, Oracle) | aws, discovery-client, kafka, tracing | index pages, [Kafka instrumentation](../micronaut-tracing/components/opentelemetry-kafka.md#tests) |
| CI and release through GitHub Actions workflows (`.github/workflows/`). Maven Central is named explicitly by discovery-client, kafka, micrometer and tracing | all six | architecture and index pages |

### Versions at the documented commits

| Part | Version | Micronaut line |
|---|---|---|
| micronaut-aws | 5.1.1 | Micronaut 5.1 |
| micronaut-discovery-client | 5.2.0 | Micronaut 5.2.x |
| micronaut-kafka | 6.3.1 | Micronaut 5.2 (forces `micronaut-platform:5.2.5`) |
| micronaut-micrometer | 6.1.2 | Micronaut 5.2 |
| micronaut-tracing | 8.3.0 | Micronaut core 5.2.9 |
| micronaut-mcp | 2.2.0 | Micronaut 5 |

micronaut-aws is on the 5.1 line and the others on 5.2. Whether the combination is supported is not determined from the sources. In practice it would be governed by the Micronaut platform BOM, which is outside this system.
