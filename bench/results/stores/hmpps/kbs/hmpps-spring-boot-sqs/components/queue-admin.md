---
title: Queue admin endpoints
summary: The /queue-admin REST endpoints (retry, selective retry/delete, search, get, purge DLQs and queues), their security, limits, response shapes, telemetry events and the DLQ scanning algorithm behind them.
order: 50
sources:
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueResource.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsReactiveQueueResource.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueService.kt
  - test-app/src/main/kotlin/uk/gov/justice/digital/hmpps/templatepackagename/config/ResourceServerConfiguration.kt
  - test-app/helm_deploy/hmpps-template-kotlin/example/ingress.yaml
  - release-notes/7.x.md
---

# Queue admin endpoints

Any servlet or reactive application that configures at least one queue other than `audit` gets a `@RestController` mounted at `/queue-admin`. The servlet version is `HmppsQueueResource`; the reactive version is `HmppsReactiveQueueResource`. Exactly one is registered, depending on `@ConditionalOnWebApplication`. The servlet class creates a private `HmppsReactiveQueueResource` and calls its `suspend` methods under `runBlocking` (`HmppsQueueResource.kt:16-86`), so the two share identical behaviour, validation and errors.

## Endpoint inventory

| Method | Path | Body / params | Returns | Service call |
|---|---|---|---|---|
| `PUT` | `/queue-admin/retry-dlq/{dlqName}` | — | `RetryDlqResult{messagesFoundCount}` | `retryDlqMessages` |
| `PUT` | `/queue-admin/retry-all-dlqs` | — | `List<RetryDlqResult>` | `retryAllDlqs` |
| `PUT` | `/queue-admin/purge-queue/{queueName}` | — | `PurgeQueueResult{messagesFoundCount}` | `findQueueToPurge` + `purgeQueue` |
| `GET` | `/queue-admin/get-dlq-messages/{dlqName}` | `maxMessages` (default 100, 0..1000) | `GetDlqResult{messagesFoundCount, messagesReturnedCount, messages}` | `getDlqMessages` |
| `GET` | `/queue-admin/search-dlq-messages/{dlqName}` | `filter` (optional), `maxMessages` (default 100, 0..1000) | `SearchDlqResult{...}` | `searchDlqMessages` |
| `PUT` | `/queue-admin/retry-dlq-messages/{dlqName}` | `{"messageIds": [...]}` (at most 100) | `RetryDlqMessagesResult{messagesFoundCount, messagesRetriedCount, retriedMessageIds, notFoundMessageIds}` | `retryDlqMessagesByIds` |
| `PUT` | `/queue-admin/delete-dlq-messages/{dlqName}` | `{"messageIds": [...]}` (deduplicated, at most 100) | `DeleteDlqMessagesResult{messagesFoundCount, messagesDeletedCount, deletedMessageIds, notFoundMessageIds, failedMessageIds}` | `deleteDlqMessagesByIds` |

Each `DlqMessage` is `{body: Map, messageId, approximateReceiveCount}`. The body is parsed with Gson (`ToNumberPolicy.LONG_OR_DOUBLE`) into a `HashMap`, so a DLQ message whose body is not a JSON object cannot be returned. This is inferred from `toDlqMessage` (`HmppsQueueService.kt:137-141`).

Errors: an unknown `dlqName` or `queueName` gives `404` (`ResponseStatusException`). A `maxMessages` outside `0..MAX_DLQ_MESSAGES_LIMIT` (1000), or more than `MAX_RETRY_MESSAGE_IDS_LIMIT` (100) ids, gives `400` (`HmppsReactiveQueueResource.kt:104-114`).

## Security

- Every endpoint except `retry-all-dlqs` has `@PreAuthorize("hasRole(@environment.getProperty('hmpps.sqs.queueAdminRole', 'ROLE_QUEUE_ADMIN'))")`.
- `retry-all-dlqs` is `permitAll()` unless the property `hmpps.sqs.protectRetryAll` is present. It is meant for the in-namespace Kubernetes CronJob from the generic-service Helm chart.
- The library does not enable method security or JWT validation itself. In `test-app` that comes from `hmpps-kotlin-spring-boot-starter`, and `ResourceServerConfiguration` adds `/queue-admin/retry-all-dlqs` to the unauthenticated paths. The example ingress (`test-app/helm_deploy/hmpps-template-kotlin/example/ingress.yaml`) shows blocking `/queue-admin` from outside the namespace.
- For selective retry and delete, the caller's `Principal.name` is recorded as `retried-by` / `deleted-by` in telemetry.

## Operations in detail

### Whole-DLQ retry: `retry-dlq`, `retry-all-dlqs`

`HmppsQueue.retryDlqMessages()` counts visible messages on the DLQ. If the count is above 0, it calls SQS `StartMessageMoveTask(sourceArn = dlqArn, destinationArn = queueArn)` and returns at once (`HmppsQueueService.kt:72-93`). Moving happens asynchronously in AWS, so `messagesFoundCount` is a snapshot, not a moved count. Queues without a DLQ return `RetryDlqResult(0)`. `retry-all-dlqs` runs this for every configured queue in turn.

### Purge: `purge-queue`

`findQueueToPurge(queueName)` first matches a main queue by name, excluding the `audit` queue, then a DLQ by name. `purgeQueue` counts messages and calls `PurgeQueue` only if the count is above 0 (`HmppsQueueService.kt:284-302`).

### DLQ scanning (get, search, selective retry, selective delete)

SQS cannot address a message by id, so the four message-level operations share `scanDlqMessages` (`HmppsQueueService.kt:99-134`). It works like this:

- Receive **one message at a time** with `visibilityTimeout=1` and `waitTimeSeconds=2` (long poll), asking for all message and system attributes.
- Track the message ids already seen. The scan limit is the DLQ's approximate visible count taken at the start, and only distinct messages count towards it.
- Stop after 3 consecutive empty receives, after 3 consecutive duplicates, or when the callback returns `true`. The callback returns `true` once it has enough matches or every requested id has been handled.

Consequences:

- Messages read by a scan become invisible for about 1 second, so a concurrent reader may miss them.
- Ids that were in flight or arrived late appear in `notFoundMessageIds`. Repeating the call is the documented remedy.
- **FIFO DLQs**: SQS only releases the head message of each message group, so messages behind it in the same group are reported as not found until the head is retried or deleted.

`search-dlq-messages` matches if `filter` is empty, the raw body contains `filter`, or `messageId == filter`.

### Selective retry: `retry-dlq-messages`

For each matching message (`HmppsQueueService.kt:176-233`):

1. `ChangeMessageVisibility` to 30 s, so the message cannot reappear mid-operation.
2. `SendMessage` to the main queue with the same body and message attributes. On a FIFO queue it also copies `MessageGroupId` and `MessageDeduplicationId`.
3. `DeleteMessage` from the DLQ.

Sending happens before deleting, so a failure between the two can duplicate a message but not lose one. That ordering is visible in the code; the code does not state the intent.

### Selective delete: `delete-dlq-messages`

Matching messages are deleted one by one. A per-message failure (other than coroutine cancellation) is logged and reported in `failedMessageIds`, and the remaining messages are still processed (`HmppsQueueService.kt:235-282`).

## Telemetry events (Application Insights `customEvents`)

| Event name | When | Properties |
|---|---|---|
| `RetryDLQ` | a whole-DLQ retry started with more than 0 messages | `dlq-name`, `messages-found` |
| `RetryDLQMessagesById` | at least one message selectively retried | `dlq-name`, `messages-requested`, `messages-retried`, `retried-by`? |
| `DeleteDLQMessagesById` | at least one delete attempted (success or failure) | `dlq-name`, `messages-requested`, `messages-deleted`, `messages-failed`, `message-ids`, `deleted-by`? |
| `PurgeQueue` | purge of a non-empty queue | `queue-name`, `messages-found` |

A related event, `<eventType>-sent-to-dlq`, is emitted by the error handler, not by this component. See [Messaging helpers](messaging.md#error-visibility-timeouts).

## OpenAPI

The library ships no OpenAPI annotations for these endpoints. Consumers' generators may need to scan the package `uk.gov.justice.hmpps.sqs` (README "Open API Docs").
