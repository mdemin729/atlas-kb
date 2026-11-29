---
title: Interfaces
summary: What crosses the boundary of hmpps-spring-boot-sqs - the published Maven artifacts, the /queue-admin endpoints and health contributors it adds to consuming services, and the AWS, Spring and telemetry dependencies it consumes.
order: 20
sources:
  - build.gradle.kts
  - hmpps-sqs-spring-boot-autoconfigure/build.gradle.kts
  - hmpps-sqs-spring-boot-starter/build.gradle.kts
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueResource.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsReactiveQueueResource.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsSqsProperties.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsSqsConfiguration.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/audit/HmppsAuditService.kt
provides:
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
    note: Spring Boot starter for SQS/SNS; version 7.6.0 at this commit
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-autoconfigure"
    note: Auto-configuration library pulled in by the starter
  - kind: http-endpoint
    name: "PUT /queue-admin/retry-dlq/{dlqName}"
    note: Added to every consuming service; moves all DLQ messages back to the main queue
  - kind: http-endpoint
    name: "PUT /queue-admin/retry-all-dlqs"
    note: Called by the generic-service retry-dlq CronJob; unsecured unless hmpps.sqs.protectRetryAll is set
  - kind: http-endpoint
    name: "PUT /queue-admin/purge-queue/{queueName}"
  - kind: http-endpoint
    name: "GET /queue-admin/get-dlq-messages/{dlqName}"
  - kind: http-endpoint
    name: "GET /queue-admin/search-dlq-messages/{dlqName}"
  - kind: http-endpoint
    name: "PUT /queue-admin/retry-dlq-messages/{dlqName}"
  - kind: http-endpoint
    name: "PUT /queue-admin/delete-dlq-messages/{dlqName}"
consumes:
  - kind: service
    name: "Amazon SQS"
    note: One SqsAsyncClient per queue and DLQ
  - kind: service
    name: "Amazon SNS"
    note: One SnsAsyncClient per topic
  - kind: package
    name: "software.amazon.awssdk:sqs"
  - kind: package
    name: "software.amazon.awssdk:sns"
  - kind: package
    name: "software.amazon.awssdk:sts"
  - kind: package
    name: "io.awspring.cloud:spring-cloud-aws-starter-sqs"
  - kind: package
    name: "io.awspring.cloud:spring-cloud-aws-starter-sns"
  - kind: package
    name: "io.awspring.cloud:spring-cloud-aws-sqs"
  - kind: package
    name: "io.awspring.cloud:spring-cloud-aws-sns"
  - kind: package
    name: "org.springframework.retry:spring-retry"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-web"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-webmvc"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-webflux"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-security"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-actuator"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-gson"
  - kind: package
    name: "org.springframework.boot:spring-boot-jackson2"
  - kind: package
    name: "com.microsoft.azure:applicationinsights-core"
  - kind: package
    name: "io.opentelemetry:opentelemetry-api"
  - kind: package
    name: "org.jetbrains.kotlinx:kotlinx-coroutines-reactor"
  - kind: package
    name: "org.jetbrains.kotlinx:kotlinx-coroutines-jdk8"
---

# Interfaces

This repository is a library. Its run-time interfaces (HTTP endpoints, health contributors, the queues and topics) appear **inside each consuming Spring Boot service**, under that service's host name. Queue and topic names are never fixed in the library; they come from each consumer's `hmpps.sqs` configuration, so no topic or queue names are listed in the machine-readable section.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` | Starter published to Maven Central, version `7.6.0`. Brings in the autoconfigure module plus AWS SDK, Spring Cloud AWS, Spring Boot web/security/actuator and Application Insights as `api` dependencies. | `hmpps-sqs-spring-boot-starter/build.gradle.kts`, `build.gradle.kts:13-14` |
| package | `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-autoconfigure` | All library code; auto-configuration class `uk.gov.justice.hmpps.sqs.HmppsSqsConfiguration`. | `hmpps-sqs-spring-boot-autoconfigure/build.gradle.kts`, `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` |
| http-endpoint | `PUT /queue-admin/retry-dlq/{dlqName}` | Starts an SQS message move task from DLQ to main queue. Role `hmpps.sqs.queueAdminRole` (default `ROLE_QUEUE_ADMIN`). | `HmppsReactiveQueueResource.kt:19-23` |
| http-endpoint | `PUT /queue-admin/retry-all-dlqs` | Retries every DLQ. `permitAll()` unless `hmpps.sqs.protectRetryAll` is set. | `HmppsReactiveQueueResource.kt:30-32` |
| http-endpoint | `PUT /queue-admin/purge-queue/{queueName}` | Purges a main queue (not `audit`) or a DLQ. | `HmppsReactiveQueueResource.kt:38-42` |
| http-endpoint | `GET /queue-admin/get-dlq-messages/{dlqName}?maxMessages=` | Peeks up to `maxMessages` (default 100, max 1000) DLQ messages. | `HmppsReactiveQueueResource.kt:48-52` |
| http-endpoint | `GET /queue-admin/search-dlq-messages/{dlqName}?filter=&maxMessages=` | Peeks messages whose body contains `filter` or whose messageId equals it. | `HmppsReactiveQueueResource.kt:61-69` |
| http-endpoint | `PUT /queue-admin/retry-dlq-messages/{dlqName}` | Body `{"messageIds":[...]}` (at most 100). Retries those messages only. | `HmppsReactiveQueueResource.kt:74-82` |
| http-endpoint | `PUT /queue-admin/delete-dlq-messages/{dlqName}` | Body `{"messageIds":[...]}` (at most 100 distinct). Permanently deletes those messages. | `HmppsReactiveQueueResource.kt:87-95` |
| other | Actuator health contributors `<queueId>-health`, `<topicId>-health` | Appear on the consumer's `/health` page with queue/DLQ depth and topic subscription counts. | `HmppsQueueFactory.kt:57-59`, `HmppsTopicFactory.kt:27-31` |
| other | Spring beans `<queueId>-sqs-client`, `<queueId>-sqs-dlq-client`, `<topicId>-sns-client`, `hmppsQueueContainerFactoryProxy`, `hmppsQueueService`, `hmppsAuditService` | Injectable by name in consuming services. | `HmppsSqsConfiguration.kt`, `HmppsQueueFactory.kt` |
| other | Kotlin API | `HmppsQueueService.findBy*`, `HmppsTopic.publish`, `HmppsQueue.sendMessage`, `HmppsAuditService.publishEvent`, `SnsMessage`, `eventTypeMessageAttributes`, `countMessagesOnQueue`, `countAllMessagesOnQueue`. | [Messaging helpers](components/messaging.md) |
| other | Message attribute convention | Every published or sent message gets String attribute `eventType`; audit messages use `eventType=hmpps-audit-event`. W3C `traceparent`/`tracestate` are injected unless `noTracing=true`. | `HmppsQueueService.kt:365-373`, `HmppsAuditService.kt:38`, `TraceInjectingExecutionInterceptor.kt` |
| other | App Insights custom events | `<eventType>-sent-to-dlq`, `RetryDLQ`, `RetryDLQMessagesById`, `DeleteDLQMessagesById`, `PurgeQueue`. | `HmppsErrorVisibilityHandler.kt:51`, `HmppsQueueService.kt` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | Amazon SQS | Queues and DLQs named by `hmpps.sqs.queues.*.queueName` / `dlqName`. Operations used: `GetQueueUrl`, `GetQueueAttributes`, `SendMessage`, `ReceiveMessage`, `DeleteMessage`, `ChangeMessageVisibility`, `PurgeQueue`, `StartMessageMoveTask`, and `CreateQueue` (LocalStack only). | `HmppsQueueService.kt`, `HmppsQueue.kt`, `HmppsQueueFactory.kt` |
| service | Amazon SNS | Topics by `hmpps.sqs.topics.*.arn`. Operations: `Publish`, `GetTopicAttributes`; `CreateTopic` and `Subscribe` on LocalStack only. | `HmppsTopic.kt`, `HmppsTopicHealth.kt`, `HmppsTopicFactory.kt` |
| service | LocalStack (`localstack/localstack:4`) | Replaces AWS when `provider=localstack`, at `hmpps.sqs.localstackUrl` (default `http://localhost:4566`). Development and test only. | `SqsClientFactory.kt:35-44`, `docker-compose-test.yml` |
| other | HMPPS Audit queue | Queue with id `audit`; `HmppsAuditService` sends `HmppsAuditEvent` JSON. The real queue name comes from consumer config. | `HmppsAuditService.kt` |
| other | Azure Application Insights | Via `TelemetryClient` (custom events) and the global OpenTelemetry API (spans). | `HmppsSqsConfiguration.kt:84-93`, `telemetry/` |
| other | AWS credentials | `DefaultCredentialsProvider` (web identity / IRSA) when `useWebToken=true`. | `SqsClientFactory.kt:18-23` |
| other | Configuration | `hmpps.sqs.*` (see [Configuration](configuration.md)), typically from env vars `HMPPS_SQS_QUEUES_<ID>_QUEUE_NAME`, `HMPPS_SQS_QUEUES_<ID>_DLQ_NAME`, `HMPPS_SQS_TOPICS_<ID>_ARN`; `hmpps.sqs.queueAdminRole`, `hmpps.sqs.protectRetryAll`, `spring.application.name`. | `HmppsSqsProperties.kt`, `HmppsQueueResource.kt`, `HmppsSqsConfiguration.kt:121` |
| package | `software.amazon.awssdk:sqs`, `software.amazon.awssdk:sns`, `software.amazon.awssdk:sts` | AWS SDK v2 (BOM 2.54.4). `sqs` arrives transitively through Spring Cloud AWS. | `hmpps-sqs-spring-boot-starter/build.gradle.kts` |
| package | `io.awspring.cloud:spring-cloud-aws-starter-sqs`, `io.awspring.cloud:spring-cloud-aws-starter-sns`, `io.awspring.cloud:spring-cloud-aws-sqs`, `io.awspring.cloud:spring-cloud-aws-sns` | 4.1.0, with `spring-cloud-aws-autoconfigure` excluded. Provides `@SqsListener`, listener containers, interceptors. | `hmpps-sqs-spring-boot-autoconfigure/build.gradle.kts:24-33` |
| package | `org.springframework.retry:spring-retry` | 2.0.13 (pinned for CVE-2026-41710). `RetryTemplate` for publish/send. | same |
| package | `org.springframework.boot:spring-boot-starter-web`, `-webmvc`, `-webflux`, `-security`, `-actuator`, `-gson`, `spring-boot-jackson2` | Spring Boot 4.1.1. | same |
| package | `com.microsoft.azure:applicationinsights-core` | 3.7.9, `TelemetryClient`. | same |
| package | `io.opentelemetry:opentelemetry-api` | Tracing API. | same |
| package | `org.jetbrains.kotlinx:kotlinx-coroutines-reactor`, `kotlinx-coroutines-jdk8` | `suspend` resources and `CompletableFuture.await`. | same |

Development-only dependencies (JUnit, Mockito, Testcontainers `org.testcontainers:localstack`, WireMock, `hmpps-kotlin-spring-boot-starter` in the test apps) are not listed above.
