---
title: Architecture
summary: C4-style view of the hmpps-spring-boot-sqs library - Gradle modules, the auto-configured beans it adds to a consuming Spring Boot service, key design decisions and directory layout.
order: 10
sources:
  - settings.gradle.kts
  - build.gradle.kts
  - hmpps-sqs-spring-boot-autoconfigure/build.gradle.kts
  - hmpps-sqs-spring-boot-starter/build.gradle.kts
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsSqsConfiguration.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueService.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueFactory.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
---

# Architecture

`hmpps-spring-boot-sqs` is not a deployable service. It is a **Spring Boot starter library** that HMPPS (His Majesty's Prison and Probation Service) Kotlin services add as a dependency. At start-up it reads the `hmpps.sqs` configuration and registers, for each configured queue and topic, AWS SDK clients, health indicators, SQS listener container factories, and (optionally) queue-admin REST endpoints and an audit publisher. Everything it "provides" at run time is therefore provided *by the consuming service* that embeds it.

## Context view

```mermaid
flowchart LR
  subgraph consumer["Consuming HMPPS Spring Boot service"]
    app["Service code<br/>(@SqsListener, publish, sendMessage)"]
    lib["hmpps-sqs-spring-boot-starter<br/>(auto-configuration)"]
    app --> lib
  end
  ops["Engineers / ops tooling"] -->|"PUT/GET /queue-admin/*"| lib
  cron["generic-service retry-dlq CronJob"] -->|"PUT /queue-admin/retry-all-dlqs"| lib
  k8s["Kubernetes probes / monitoring"] -->|"GET /health"| lib
  lib -->|"SqsAsyncClient"| sqs["Amazon SQS<br/>(queues and DLQs)"]
  lib -->|"SnsAsyncClient"| sns["Amazon SNS<br/>(topics)"]
  lib -->|"OpenTelemetry spans,<br/>TelemetryClient events"| appins["Azure Application Insights"]
  lib -.->|"provider=localstack"| localstack["LocalStack<br/>(tests and local runs)"]
```

- **Users** are the developers of consuming services (via the Kotlin API and properties), operators calling the `/queue-admin` endpoints, and the Kubernetes retry CronJob from the `hmpps-helm-charts` generic-service chart (referenced in comments in `HmppsQueueResource.kt`).
- **External systems**: Amazon SQS and SNS in production (`provider=aws`), LocalStack when `provider=localstack`, and Application Insights through `com.microsoft.azure:applicationinsights-core` `TelemetryClient` and the global OpenTelemetry API.

## Container / module view

The Gradle build (`settings.gradle.kts`) has four modules:

| Module | Published? | Role |
|---|---|---|
| `hmpps-sqs-spring-boot-autoconfigure` | Yes, artifact `hmpps-sqs-spring-boot-autoconfigure` | All library code: properties, auto-configuration, factories, resources, telemetry. |
| `hmpps-sqs-spring-boot-starter` | Yes, artifact `hmpps-sqs-spring-boot-starter` | No code; an `api(...)` dependency bundle on the autoconfigure module plus AWS SDK, Spring Cloud AWS, Spring Boot web/security/actuator, Application Insights (`hmpps-sqs-spring-boot-starter/build.gradle.kts`). |
| `test-app` | No | Copy of `hmpps-template-kotlin` (servlet) using the starter; integration tests against LocalStack. |
| `test-app-reactive` | No | Thinner WebFlux copy that proves the reactive variants. |

Both published artifacts share group `uk.gov.justice.service.hmpps` and version `7.6.0` (`build.gradle.kts:13-14`).

### Components inside the autoconfigure module

```mermaid
flowchart TD
  props["HmppsSqsProperties<br/>(hmpps.sqs.*)"]
  config["HmppsSqsConfiguration<br/>(@AutoConfiguration entry)"]
  topicFactory["HmppsTopicFactory"]
  queueFactory["HmppsQueueFactory"]
  clientFactories["SqsClientFactory / SnsClientFactory"]
  service["HmppsQueueService<br/>(registry of HmppsQueue / HmppsTopic)"]
  resource["HmppsQueueResource (servlet)<br/>HmppsReactiveQueueResource (reactive)"]
  proxy["HmppsQueueSqsListenerContainerFactory<br/>bean hmppsQueueContainerFactoryProxy"]
  errVis["HmppsErrorVisibilityHandler"]
  health["HmppsQueueHealth / HmppsTopicHealth"]
  audit["HmppsAuditService"]
  tracing["TraceInjectingExecutionInterceptor<br/>TraceExtractingMessageInterceptor"]

  config --> props
  config --> service
  service --> topicFactory
  service --> queueFactory
  topicFactory --> clientFactories
  queueFactory --> clientFactories
  queueFactory --> errVis
  queueFactory --> health
  topicFactory --> health
  clientFactories --> tracing
  queueFactory --> tracing
  resource --> service
  audit --> service
  proxy -->|"per-queue factories"| queueFactory
```

Details of each component are in [Auto-configuration and bean creation](components/auto-configuration.md), [Queue admin endpoints](components/queue-admin.md), [Messaging helpers](components/messaging.md) and [Telemetry and tracing](components/telemetry.md).

## Key design decisions

### Configuration-driven, one client per queue / DLQ / topic

HMPPS services historically gave each queue its own credentials, so the library creates a separate `SqsAsyncClient` for each queue and each DLQ, and a separate `SnsAsyncClient` per topic (README "SQS Beans"). Clients are registered as singletons named `<queueId>-sqs-client`, `<queueId>-sqs-dlq-client` and `<topicId>-sns-client`. Since 3.0 `useWebToken` defaults to `true` (IRSA / `DefaultCredentialsProvider`), so the per-queue access keys are deprecated but still supported (`SqsClientFactory.kt:17-33`).

### Beans are registered imperatively, not via `@Bean`

The number of queues is only known from configuration, so `HmppsQueueFactory` and `HmppsTopicFactory` call `context.beanFactory.registerSingleton(...)` for each client and listener factory, and register health contributors directly with the actuator registry. Each registration first looks up an existing bean/contributor of the same name and reuses it if found (`HmppsQueueFactory.kt:62-65`, `HmppsSqsConfiguration.kt:38-56`). This is the override mechanism: a consumer that declares a bean called `outboundqueue-sqs-client` (as `test-app`'s `IntegrationTestBase.SqsConfig` does) wins. A side effect is that `@SpyBean` cannot target the generated beans unless they are overridden this way.

### Everything is created eagerly in `HmppsQueueService`'s constructor

`HmppsQueueService` creates all topics, then all queues, in its property initialisers (`HmppsQueueService.kt:50-51`). Topics come first so that LocalStack queues can be subscribed to them. `hmppsQueueContainerFactoryProxy` is `@DependsOn("hmppsQueueService")` so that the per-queue `HmppsQueueDestinationContainerFactory` singletons exist before the proxy collects them.

### LocalStack provisioning built in

With `provider=localstack` the factories create queues (with redrive policy to the DLQ), FIFO attributes, topics and subscriptions with filter policies at start-up (`HmppsQueueFactory.kt:134-187`, `HmppsTopicFactory.kt:41-63`). This replaces the shell scripts services used to need. Tests use `${random.uuid}` names so each Spring context gets fresh resources.

### Listener routing by queueId through a proxy factory

`@SqsListener("<queueId>", factory = "hmppsQueueContainerFactoryProxy")` uses the *queueId*, not the AWS queue name. `HmppsQueueSqsListenerContainerFactory` picks the per-queue factory whose destination matches the logical name and rewrites the container's queue names to the configured `queueName` (`HmppsQueueSqsListenerContainerFactory.kt:22-35`). This keeps real queue names out of code; they arrive through environment variables from Kubernetes secrets.

### Servlet and reactive support from one code base

Health registries and admin resources are chosen with `@ConditionalOnWebApplication(type = SERVLET | REACTIVE)`. The reactive resource holds the logic as `suspend` functions; the servlet `HmppsQueueResource` wraps it and calls it under `runBlocking` (`HmppsQueueResource.kt:16-23`).

### Spring Cloud AWS auto-configuration excluded

The starters `spring-cloud-aws-starter-sqs` / `-sns` are imported with `spring-cloud-aws-autoconfigure` excluded, and the configuration imports only `SqsBootstrapConfiguration` (`HmppsSqsConfiguration.kt:61`). The library therefore owns client creation completely. A `SqsListenerConfigurer` bean sets `LegacyJackson2MessageConverterMigration` with the Jackson 2 `ObjectMapper` so listener payload conversion keeps Jackson 2 behaviour, while the library's own parsing uses Jackson 3 `JsonMapper` (release notes 7.0.0).

### Audit queue is special

A queue with id `audit` (`AUDIT_ID`) enables `HmppsAuditService`, is not on its own enough to enable the admin resource, and can never be purged through `purge-queue` (`HmppsSqsConfiguration.kt:130-148`, `HmppsQueueService.kt:299`).

## Directory layout

| Path | Contents |
|---|---|
| `hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/` | Core package: configuration, properties, factories, `HmppsQueue`, `HmppsTopic`, service, resources, health, `SnsMessage`, `Types.kt`. |
| `.../sqs/audit/` | `HmppsAuditService`, `HmppsAuditEvent`. |
| `.../sqs/telemetry/` | OpenTelemetry interceptors. |
| `hmpps-sqs-spring-boot-autoconfigure/src/main/resources/META-INF/spring/` | `AutoConfiguration.imports` registering `HmppsSqsConfiguration`. |
| `hmpps-sqs-spring-boot-autoconfigure/src/test/` | Unit tests with mocked clients. |
| `hmpps-sqs-spring-boot-starter/` | Build script only. |
| `test-app/`, `test-app-reactive/` | Example consumer apps and integration tests, including Helm charts and workflows copied from the template (inert in this repo). |
| `release-notes/` | Per-major-version change logs (`1.x.md` to `7.x.md`). |
| `readme-docs/` | Contributing, publishing, running locally. |
| `docker-compose-test.yml`, `create-test-messages.sh` | Standalone LocalStack and sample messages. |
