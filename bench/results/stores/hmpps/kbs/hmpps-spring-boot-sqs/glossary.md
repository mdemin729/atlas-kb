---
title: Glossary
summary: Definitions of HMPPS, AWS and library-specific terms used in hmpps-spring-boot-sqs - queueId, DLQ, redrive, error visibility timeout, audit queue, IRSA, LocalStack, SnsMessage and more.
order: 100
sources:
  - README.md
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsSqsProperties.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueService.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/SnsMessage.kt
---

# Glossary

| Term | Meaning |
|---|---|
| **HMPPS** | His Majesty's Prison and Probation Service. This library is "very opinionated towards usage within HMPPS" (README). |
| **queueId / topicId** | The key under `hmpps.sqs.queues` / `hmpps.sqs.topics`. A logical name used in bean names, `@SqsListener` and `findByQueueId`. It must be lowercase, and in practice letters only, so that environment-variable binding works. It is distinct from the AWS queue name. |
| **queueName / dlqName** | The real SQS queue names, usually injected from Kubernetes secrets. |
| **DLQ** | Dead letter queue. SQS moves a message there after `maxReceiveCount` failed deliveries, via the main queue's redrive policy. |
| **RedrivePolicy / maxReceiveCount** | SQS queue attribute linking a queue to its DLQ, with the number of deliveries (including the first) before redrive. The library reads it at run time and creates it only on LocalStack (`dlqMaxReceiveCount`). |
| **Message move task** | Native SQS `StartMessageMoveTask` API, used by `retry-dlq` / `retry-all-dlqs` to move DLQ messages back asynchronously. |
| **Error visibility timeout** | Library feature: after a listener failure, change the message's visibility timeout to the next value in a configured list, spacing out retries before the message reaches the DLQ. |
| **eventType** | String message attribute that every library-published message carries. It drives span names, per-event retry timeouts and DLQ telemetry names. |
| **noTracing** | Message attribute (`"true"`) that suppresses trace-context injection for one message. |
| **propagateTracing** | Queue/topic flag. When `false`, received messages are not linked to the publisher's trace and clients do not inject context. |
| **SnsMessage** | Library data class for the SNS envelope (`Message`, `MessageId`, `MessageAttributes`) that arrives on SQS queues subscribed to SNS topics. |
| **hmppsQueueContainerFactoryProxy** | Bean name of the listener container factory that routes `@SqsListener(queueId)` to the right queue's client. |
| **Audit queue** | A queue configured with id `audit`. It enables `HmppsAuditService`, is excluded from `purge-queue`, and does not on its own enable the admin endpoints. |
| **HmppsAuditEvent** | Payload sent to the audit queue: `what`, `who`, `service`, `when`, optional `subjectId`, `subjectType`, `correlationId`, `details`. |
| **Queue admin** | The `/queue-admin/*` REST endpoints added to consuming services (see [Queue admin endpoints](components/queue-admin.md)). |
| **ROLE_QUEUE_ADMIN** | Default role for the admin endpoints; override with `hmpps.sqs.queueAdminRole`. |
| **Provider** | `aws` (real AWS) or `localstack` (local emulator), from `hmpps.sqs.provider`. |
| **LocalStack** | AWS emulator used for local runs and integration tests. With `provider=localstack` the library creates queues, topics and subscriptions itself. |
| **useWebToken / IRSA** | IAM Roles for Service Accounts on Cloud Platform. With `useWebToken=true` (the default) the AWS default credentials chain is used and per-queue keys are unnecessary. |
| **Cloud Platform** | MoJ's Kubernetes hosting platform. Queues and topics are provisioned by Terraform in the `cloud-platform-environments` repository. |
| **generic-service chart** | Shared HMPPS Helm chart (`hmpps-helm-charts`). It maps secrets to environment variables via `namespace_secrets` and offers a CronJob that calls `retry-all-dlqs`. |
| **hmpps-template-kotlin** | Template project for HMPPS Kotlin services; `test-app` is a copy of it. |
| **MAX_DLQ_MESSAGES_LIMIT / MAX_RETRY_MESSAGE_IDS_LIMIT** | Constants `1000` and `100` capping `maxMessages` and `messageIds` on the admin endpoints (`HmppsQueueService.kt:31-34`). |
| **FIFO** | First-in-first-out SQS queue or SNS topic, signalled by a `.fifo` suffix. FIFO queues may only subscribe to FIFO topics, and publishing to a FIFO topic needs `messageGroupId`. |
