---
title: Configuration (hmpps.sqs properties)
summary: Every hmpps.sqs property (global, QueueConfig, TopicConfig, admin-security flags), its default, the start-up validation rules, and how Kubernetes secrets map onto HMPPS_SQS_* environment variables.
order: 30
sources:
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsSqsProperties.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueResource.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/Types.kt
  - test-app/src/test/resources/application-test.yml
  - test-app/helm_deploy/hmpps-template-kotlin/values.yaml
  - README.md
---

# Configuration (hmpps.sqs properties)

All behaviour is driven by `@ConfigurationProperties(prefix = "hmpps.sqs")` bound into `HmppsSqsProperties` (`hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsSqsProperties.kt`). The properties are validated in the data class's `init` block, so a bad configuration fails application start-up with `InvalidHmppsSqsPropertiesException`.

## Global properties

| Property | Default | Meaning |
|---|---|---|
| `hmpps.sqs.provider` | `aws` | `aws` or `localstack`. Anything else throws `InvalidProviderType` (`Types.kt:7`) when queues are built. |
| `hmpps.sqs.region` | `eu-west-2` | AWS region for all clients. |
| `hmpps.sqs.localstackUrl` | `http://localhost:4566` | Endpoint override, used only for `localstack`. |
| `hmpps.sqs.queues` | empty | Map `queueId -> QueueConfig`. |
| `hmpps.sqs.topics` | empty | Map `topicId -> TopicConfig`. |
| `hmpps.sqs.useWebToken` | `true` | Use `DefaultCredentialsProvider` (web identity / IRSA). If `false`, static access keys are required per queue/DLQ/topic. |
| `hmpps.sqs.defaultErrorVisibilityTimeout` | `[0]` | List of seconds between retries after a listener failure; fallback for all queues. Written as a comma-separated list in YAML. |
| `hmpps.sqs.queueAdminRole` | `ROLE_QUEUE_ADMIN` (in `@PreAuthorize` SpEL) | Role required by the admin endpoints. Not a field of `HmppsSqsProperties`; read with `@environment.getProperty` (`HmppsQueueResource.kt:20`). |
| `hmpps.sqs.protectRetryAll` | absent | If the property exists at all, `PUT /queue-admin/retry-all-dlqs` requires `queueAdminRole`; otherwise `permitAll()` (`HmppsQueueResource.kt:31`). Added in 7.3.0. |

## QueueConfig (`hmpps.sqs.queues.<queueId>.*`)

| Property | Default | Meaning |
|---|---|---|
| `queueName` | required | AWS / LocalStack queue name. A `.fifo` suffix makes the queue FIFO (`isFifo()`). |
| `dlqName` | `""` | DLQ name. Empty means "no DLQ"; DLQ client, health detail and admin operations are then skipped. |
| `subscribeTopicId` | `""` | LocalStack only: topicId to subscribe this queue to at start-up. |
| `subscribeFilter` | `""` | LocalStack only: SNS `FilterPolicy` JSON for that subscription. |
| `dlqMaxReceiveCount` | `5` | LocalStack only: `maxReceiveCount` in the generated redrive policy. |
| `visibilityTimeout` | `30` | LocalStack only: queue `VisibilityTimeout` attribute. |
| `errorVisibilityTimeout` | `null` | Per-queue retry back-off list; overrides `defaultErrorVisibilityTimeout`. |
| `eventErrorVisibilityTimeout` | `null` | Map `eventType -> list`; overrides the queue list for that event type. |
| `propagateTracing` | `true` | Whether trace context is injected on send and linked on receive (see [Telemetry](components/telemetry.md)). |
| `queueAccessKeyId`, `queueSecretAccessKey`, `dlqAccessKeyId`, `dlqSecretAccessKey` | `""` | Deprecated static credentials, only used when `provider=aws` and `useWebToken=false`. |

In AWS the real queue's `maxReceiveCount` comes from its redrive policy in Cloud Platform Terraform, not from this configuration; `HmppsQueue.maxReceiveCount` reads it lazily from the queue attributes (`HmppsQueue.kt:44-54`).

## TopicConfig (`hmpps.sqs.topics.<topicId>.*`)

| Property | Default | Meaning |
|---|---|---|
| `arn` | `""` | Topic ARN. Must match `arn:aws:sns:.*:.*:(.*)$`; the last segment is the topic name used to create the LocalStack topic. A `.fifo` suffix makes it FIFO. |
| `propagateTracing` | `true` | Whether the SNS client injects trace context. |
| `accessKeyId`, `secretAccessKey` | `""` | Deprecated static credentials. |

## Start-up validation rules

Implemented in `HmppsSqsProperties.init` (`HmppsSqsProperties.kt:47-157`):

- `queueId` and `topicId` must equal their lowercase form. Hyphens and underscores are not rejected, but the README warns they break environment-variable binding, so ids should be lowercase letters only.
- Every queue must have a `queueName`.
- `provider=aws` and `useWebToken=false`: queue (and DLQ, if named) access key and secret must be set; topics need access key and secret.
- `provider=aws`: every topic needs an `arn`.
- `provider=localstack`: a `subscribeTopicId` must reference a configured topic; every topic's ARN must yield a name.
- FIFO queue: its DLQ name must also end `.fifo`, and it may only subscribe to a topic whose ARN ends `.fifo`.
- No duplicates. For `aws`: queue names, DLQ names, topic ARNs and every credential field. For `localstack`: queue names, DLQ names and topic names. Duplicate secrets are masked to their first four characters in the error message.

## Deployed environments: secrets to environment variables

Queue names and topic ARNs are not written in `application.yml` for deployed environments. Cloud Platform Terraform writes them into Kubernetes secrets; the service's Helm values map secret keys onto environment variables via `namespace_secrets`; Spring relaxed binding maps them to properties:

| Environment variable | Binds to |
|---|---|
| `HMPPS_SQS_QUEUES_<QUEUEID>_QUEUE_NAME` | `hmpps.sqs.queues.<queueid>.queueName` |
| `HMPPS_SQS_QUEUES_<QUEUEID>_DLQ_NAME` | `hmpps.sqs.queues.<queueid>.dlqName` |
| `HMPPS_SQS_TOPICS_<TOPICID>_ARN` | `hmpps.sqs.topics.<topicid>.arn` |
| `HMPPS_SQS_QUEUES_<QUEUEID>_QUEUE_ACCESS_KEY_ID` etc. | deprecated credential fields |

The example `test-app/helm_deploy/hmpps-template-kotlin/values.yaml` maps topics with `HMPPS_SQS_TOPICS_INBOUNDTOPIC_TOPIC_ARN`. That name would bind to a `topicArn` property, which `TopicConfig` does not have; the README's `..._ARN` form is the one that matches `TopicConfig.arn`. The Helm chart in `test-app` is inert template content, not used by the tests.

## Example: integration-test configuration

`test-app/src/test/resources/application-test.yml` configures LocalStack with random queue names (`${random.uuid}`), filter policies, a queue without DLQ (`outboundtestnodlqqueue`), an `audit` queue, and a FIFO pair (`fifoqueuetestapp.fifo` subscribed to `arn:aws:sns:eu-west-2:000000000000:fifotopictestapp.fifo`).

```yaml
hmpps.sqs:
  provider: localstack
  queues:
    inboundqueue:
      dlqName: ${random.uuid}
      queueName: ${random.uuid}
      subscribeTopicId: inboundtopic
      subscribeFilter: '{"eventType":[ "OFFENDER_MOVEMENT-RECEPTION", "test.type"] }'
      dlqMaxReceiveCount: 1
  topics:
    inboundtopic:
      arn: arn:aws:sns:eu-west-2:000000000000:${random.uuid}
```

## Disabling the library in a test

Exclude the auto-configuration: `spring.autoconfigure.exclude=uk.gov.justice.hmpps.sqs.HmppsSqsConfiguration` (README "Running Tests in your own project without LocalStack dependency").
