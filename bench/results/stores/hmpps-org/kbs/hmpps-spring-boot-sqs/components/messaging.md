---
title: Messaging helpers (publish, send, listen, audit, error retry)
summary: Kotlin API for publishing to SNS (HmppsTopic.publish), sending to SQS (HmppsQueue.sendMessage), listening with @SqsListener and SnsMessage, HmppsAuditService, eventType attributes and error visibility timeouts.
order: 60
sources:
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsTopic.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueue.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueService.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/SnsMessage.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsErrorVisibilityHandler.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/audit/HmppsAuditService.kt
  - test-app/src/main/kotlin/uk/gov/justice/digital/hmpps/templatepackagename/service/MessageListener.kt
  - test-app/src/main/kotlin/uk/gov/justice/digital/hmpps/templatepackagename/service/OutboundEventsEmitter.kt
---

# Messaging helpers (publish, send, listen, audit, error retry)

This page covers the public Kotlin API a consuming service calls directly. All of it lives in package `uk.gov.justice.hmpps.sqs` (audit in `uk.gov.justice.hmpps.sqs.audit`).

## Looking up queues and topics

`HmppsQueueService` is the registry built at start-up (`HmppsQueueService.kt:53-56`):

| Method | Returns |
|---|---|
| `findByQueueId(queueId)` | `HmppsQueue?` |
| `findByQueueName(queueName)` | `HmppsQueue?` |
| `findByDlqName(dlqName)` | `HmppsQueue?` |
| `findByTopicId(topicId)` | `HmppsTopic?` |

The methods are `open`, and `HmppsQueueService` is `open`, so tests can spy on it or subclass it.

## Publishing to SNS: `HmppsTopic.publish`

An extension function in `HmppsTopic.kt:89-113`:

```kotlin
fun HmppsTopic.publish(
  eventType: String,
  event: String,
  noTracing: Boolean = false,
  attributes: Map<String, MessageAttributeValue> = emptyMap(),
  retryPolicy: RetryPolicy = DEFAULT_RETRY_POLICY,      // SimpleRetryPolicy, maxAttempts = 4
  backOffPolicy: BackOffPolicy = DEFAULT_BACKOFF_POLICY, // ExponentialBackOffPolicy, initialInterval = 1000ms
  messageGroupId: String? = null,                         // required for FIFO topics
): PublishResponse
```

- It builds a `PublishRequest` with message attributes `eventType` (String), plus `noTracing=true` when requested, plus the caller's `attributes`.
- It runs `snsClient.publish(...).get()` inside a Spring Retry `RetryTemplate`. The call **blocks**: about 7 s of back-off at worst with the defaults. On final failure it logs `Unable to publish <eventType> with body "<event>"` and rethrows.
- Pass `NeverRetryPolicy()` from idempotent listeners whose redelivery already provides the retries (KDoc examples in the file).

## Sending to SQS: `HmppsQueue.sendMessage`

`HmppsQueue.kt:145-170` follows the same pattern with `SendMessageRequest`. It has an extra `delayInSeconds: Int?` (SQS `DelaySeconds`) and no `messageGroupId`, so the helper cannot send to a FIFO queue directly. Build a `SendMessageRequest` yourself for FIFO queues.

## Message attribute helpers

Defined at the bottom of `HmppsQueueService.kt:365-373`, for code that builds AWS requests manually (as `OutboundEventsEmitter` in `test-app` does):

- `PublishRequest.Builder.eventTypeMessageAttributes(eventType, noTracing = false)`
- `SendMessageRequest.Builder.eventTypeMessageAttributes(eventType, noTracing = false)`
- `eventTypeSnsMap(...)`, `eventTypeSqsMap(...)` return the attribute maps.

Note that the builder helpers call `messageAttributes(...)`, which **replaces** any attributes set earlier on the builder.

The `eventType` attribute matters throughout the library. It names tracing spans (`PUBLISH <eventType>`, `RECEIVE <eventType>`), selects `eventErrorVisibilityTimeout` and names the `<eventType>-sent-to-dlq` telemetry event.

## Queue depth helpers

| Function | Counts |
|---|---|
| `SqsAsyncClient.countMessagesOnQueue(queueUrl): CompletableFuture<Int>` | `ApproximateNumberOfMessages` (visible) |
| `SqsAsyncClient.countAllMessagesOnQueue(queueUrl): CompletableFuture<Int>` | visible + `ApproximateNumberOfMessagesNotVisible` |

## Listening: `@SqsListener` with the proxy factory

```kotlin
@SqsListener("inboundqueue", factory = "hmppsQueueContainerFactoryProxy")
fun processMessage(message: SnsMessage) { ... }
```

The first argument is the **queueId**. The proxy maps it to the real queue name (see [Auto-configuration](auto-configuration.md#listener-container-factory-proxy)). There are two supported parameter styles, both shown in `test-app/src/main/kotlin/uk/gov/justice/digital/hmpps/templatepackagename/service/MessageListener.kt`:

1. `SnsMessage`: Spring Cloud AWS deserialises the SNS envelope. `SnsMessage(message, messageId, messageAttributes)` maps the JSON fields `Message`, `MessageId` and `MessageAttributes`. `MessageAttributes` is a `HashMap<String, MessageAttribute(type, value)>` with an `eventType` convenience getter (`SnsMessage.kt`).
2. `String`: parse the envelope yourself.

Since 7.0.0, interceptors and error handlers see the payload *after* deserialisation. The library therefore checks for an `SnsMessage` payload, then a `String` containing `MessageAttributes`, then the raw SQS message attributes in header `Sqs_Source_Data`. A listener typed as some other class receiving SNS-originated messages loses `eventType` detection (release notes 7.0.0).

## Error visibility timeouts

When a listener throws, the per-queue `ErrorHandler` calls `HmppsErrorVisibilityHandler.setErrorVisibilityTimeout` and then rethrows, so the message is not acknowledged (`HmppsErrorVisibilityHandler.kt:20-56`).

1. It reads `eventType` (see above), `Sqs_Msa_ApproximateReceiveCount` and the `Sqs_VisibilityTimeout` header (`QueueMessageVisibility`).
2. It picks the timeout list: `queues[id].eventErrorVisibilityTimeout[eventType]`, then `queues[id].errorVisibilityTimeout`, then `defaultErrorVisibilityTimeout`.
3. It computes the next timeout:
   - 0 if `receiveCount == maxReceiveCount` (the last attempt; the message is about to move to the DLQ);
   - otherwise `timeouts[receiveCount - 1]`;
   - or the last element when the count exceeds the list.
4. On the last attempt it logs `... because this is the last retry` and, if a `TelemetryClient` exists, tracks `<eventType>-sent-to-dlq` with `queueName`, `dlqName`, `timeouts`, `maxReceiveCount`, `messageId` and a ready-made `retryCommand` (`PUT /queue-admin/retry-dlq-messages/<dlq> {"messageIds":["<id>"]}`).
5. It calls `changeTo(nextTimeoutSeconds)` on the message visibility.

`maxReceiveCount` comes from the real queue's redrive policy. If it is unknown (no DLQ or lookup failure), a warning is logged and no DLQ telemetry is emitted. The README's App Insights queries search for traces starting `Setting error visibility timeout`.

## Audit: `HmppsAuditService`

Only registered when a queue with id `audit` exists (`HmppsAuditService.kt`).

- `suspend fun publishEvent(hmppsAuditEvent: HmppsAuditEvent): SendMessageResponse` serialises the event with Jackson 3 `JsonMapper` and sends it straight through the audit queue's `SqsAsyncClient`, with `eventType = "hmpps-audit-event"`. There is **no retry template** here, unlike `sendMessage`.
- `suspend fun publishEvent(what, subjectId?, subjectType?, correlationId?, when = Instant.now(), who, service = spring.application.name, details?)` is a convenience overload. `service!!` throws if neither an argument nor `spring.application.name` supplies it.

`HmppsAuditEvent` fields: `what`, `subjectId`, `subjectType`, `correlationId`, `when`, `who`, `service`, `details`. The consumer of these messages (HMPPS Audit) is outside this repository; the README links to internal Confluence for the field semantics.
