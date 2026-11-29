---
title: hmpps-spring-boot-sqs
summary: Spring Boot starter for HMPPS Kotlin services that auto-configures AWS SQS/SNS clients, listeners, health checks, tracing, DLQ retry timing and /queue-admin DLQ endpoints from hmpps.sqs properties.
order: 0
sources:
  - README.md
  - settings.gradle.kts
  - build.gradle.kts
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsSqsConfiguration.kt
---

# hmpps-spring-boot-sqs

`hmpps-spring-boot-sqs` is a Kotlin library from the Ministry of Justice for HMPPS (His Majesty's Prison and Probation Service) Spring Boot services that use Amazon SQS queues and SNS topics. Many HMPPS services had copied the same queue-handling code. This library packages those common patterns as Spring Boot auto-configuration, published to Maven Central as `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` (version `7.6.0` at this commit).

A consuming service declares its queues and topics under `hmpps.sqs` (real names usually arrive as `HMPPS_SQS_*` environment variables from Kubernetes secrets). The library then provides, with no further code:

- one `SqsAsyncClient` per queue and DLQ, and one `SnsAsyncClient` per topic, for AWS or LocalStack;
- actuator health indicators;
- a listener container factory addressed by queueId;
- publish/send helpers with retry;
- OpenTelemetry trace propagation through message attributes;
- configurable back-off between listener retries;
- a `/queue-admin` REST API for retrying, inspecting, searching, selectively retrying or deleting, and purging dead letter queue messages;
- an audit-event publisher when an `audit` queue is configured.

The repository has two published modules: `hmpps-sqs-spring-boot-autoconfigure`, which holds all the code, and `hmpps-sqs-spring-boot-starter`, which only bundles dependencies. It also has two unpublished example consumers, `test-app` (servlet) and `test-app-reactive` (WebFlux), which carry the integration tests against LocalStack.

**Main technologies:** Kotlin 2.4, Java 21, Spring Boot 4.1, Spring Cloud AWS 4.1 (SQS listener infrastructure only), AWS SDK v2, Spring Retry, Kotlin coroutines, OpenTelemetry API, Azure Application Insights `TelemetryClient`, Gradle with ktlint, LocalStack and Testcontainers for tests, GitHub Actions publishing to Maven Central.

## Context

```mermaid
flowchart LR
  dev["HMPPS service developers"] -->|"Gradle dependency +<br/>hmpps.sqs config"| svc
  subgraph svc["Consuming Spring Boot service"]
    lib["hmpps-sqs-spring-boot-starter"]
  end
  ops["Operators / retry CronJob"] -->|"/queue-admin/*"| svc
  probes["Kubernetes / monitoring"] -->|"/health"| svc
  svc --> sqs["Amazon SQS"]
  svc --> sns["Amazon SNS"]
  svc --> ai["Application Insights"]
  svc -.->|"tests and local runs"| ls["LocalStack"]
```

## Pages

- [Architecture](architecture.md): C4-style view of the library's Gradle modules, the auto-configured beans it adds to a consuming service, key design decisions and directory layout.
- [Interfaces](interfaces.md): The published Maven artifacts, the /queue-admin endpoints and health contributors added to consuming services, and the AWS, Spring and telemetry dependencies consumed.
- [Configuration (hmpps.sqs properties)](configuration.md): Every hmpps.sqs property with defaults, the start-up validation rules, and how Kubernetes secrets map onto HMPPS_SQS_* environment variables.
- [Auto-configuration and bean creation](components/auto-configuration.md): How HmppsSqsConfiguration and the queue/topic factories create clients, listener factories and health indicators, with bean names, conditions and override rules.
- [Queue admin endpoints](components/queue-admin.md): The /queue-admin REST endpoints, their security, limits, response shapes and telemetry events, and the DLQ scanning algorithm behind them.
- [Messaging helpers](components/messaging.md): HmppsTopic.publish, HmppsQueue.sendMessage, @SqsListener with SnsMessage, HmppsAuditService, eventType attributes and error visibility timeouts.
- [Telemetry and distributed tracing](components/telemetry.md): PUBLISH/RECEIVE OpenTelemetry spans, trace-context injection and extraction, propagateTracing vs noTracing, and Application Insights events.
- [Runtime flows](flows.md): Sequence diagrams for start-up, publishing, receive/failure/DLQ, whole-DLQ retry, and selective DLQ retry/delete.
- [Development, testing and publishing](development.md): Building and testing (unit tests, LocalStack integration tests), running the example apps, the CI pipeline and Maven Central publishing.
- [Glossary](glossary.md): HMPPS, AWS and library-specific terms such as queueId, DLQ, redrive, error visibility timeout, audit queue and IRSA.
