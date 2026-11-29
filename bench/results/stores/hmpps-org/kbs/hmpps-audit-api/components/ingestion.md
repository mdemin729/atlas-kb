---
title: Event ingestion (SQS listeners and audit services)
summary: How AuditEvent and CREATE_USER messages are consumed from SQS, normalised, persisted per audit type, optionally archived to S3, and reported to Application Insights.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/listeners/HMPPSAuditListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/listeners/HMPPSUserListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/listeners/model/AuditEvent.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/StaffAuditService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/PrisonerAuditService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/PersonOnProbationAuditService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/AuditQueueService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/UserService.kt
  - src/main/resources/application.yml
---

# Event ingestion (SQS listeners and audit services)

Ingestion is the main job of the service. Four SQS queues feed two listener classes. The audit listener routes each message through `AuditServiceFactory` to one of three type-specific services that implement `AuditServiceInterface`.

## Queues and listeners

| Queue id (hmpps-sqs) | Listener method | Target |
|---|---|---|
| `auditqueue` | `HMPPSAuditListener.onAuditEvent` | `StaffAuditService` |
| `prisonerauditqueue` | `HMPPSAuditListener.onPrisonerAuditEvent` | `PrisonerAuditService` |
| `persononprobationauditqueue` | `HMPPSAuditListener.onPersonOnProbationAuditEvent` | `PersonOnProbationAuditService` |
| `auditusersqueue` | `HMPPSUserListener.onAuditUserEvent` | `UserService` |

All listeners use `factory = "hmppsQueueContainerFactoryProxy"` from `hmpps-sqs-spring-boot-starter`. A message that throws is not acknowledged, so it is redelivered and eventually lands on the queue's DLQ. The Helm CronJob calls `PUT /queue-admin/retry-all-dlqs` every 10 minutes (`*/10 7-20 * * 1-5` in dev) to move DLQ messages back.

`application.yml:118-126` enables `asyncQueueClient` for `auditqueue`, `prisonerauditqueue`, `auditusersqueue` and a queue id called `persononprobationqueue`. That last id does not match the `persononprobationauditqueue` id used by the listener, the queue service, the Helm env vars and the local profiles. The deployed person-on-probation queue therefore does not get that setting from `application.yml`. Whether that matters was not determined from the repository.

## Message format

The audit queues carry `AuditEvent` JSON (`listeners/model/AuditEvent.kt`):

| Field | Type | Notes |
|---|---|---|
| `what` | string, required | Event name, e.g. `COURT_REGISTER_BUILDING_UPDATE` |
| `when` | ISO instant | Defaults to now; stored in column `occurred` |
| `operationId` | string | App Insights operation id |
| `subjectId`, `subjectType` | string | `subjectType` defaults to `NOT_APPLICABLE` |
| `correlationId` | string | |
| `who` | string | User who initiated the event |
| `service` | string | Originating service name; drives Athena authorisation |
| `details` | string | Expected to be a JSON string |
| `id` | UUID | Hidden; generated on save |

The user queue carries `{"eventType":"CREATE_USER","userId":"…","username":"…","emailAddress":"…"}` (`HMPPSUserListener.UserCreationEvent`). `CREATE_USER` is the only event type in `AuditUserEventType`. Any other value fails `valueOf` and the message is retried.

## Normalisation in the listener

`HMPPSAuditListener` does two things before deserialising:

1. **`patchSubjectTypeIfMissing`.** It parses the raw JSON. If `subjectType` is absent or null, it sets it to `NOT_APPLICABLE`. If parsing fails, the original message is used unchanged.
2. **`details` cleansing.** If `details` parses as JSON, it is kept, and a blank value becomes `null`. Otherwise it is wrapped as `{"details":"<original>"}`, so the Postgres `json` column always receives valid JSON. The deprecated REST insert endpoints apply the same logic.

## Per-type save path

`StaffAuditService.saveAuditEvent` and `PrisonerAuditService.saveAuditEvent` are identical apart from the type:

```mermaid
flowchart TD
  start["saveAuditEvent(auditEvent)"]
  flag{"hmpps.repository.<br/>saveToS3Bucket?"}
  s3["assign random UUID<br/>AuditS3Client.save -> parquet in bucket"]
  part["AuditAthenaClient.addPartitionForEvent<br/>ALTER TABLE ADD IF NOT EXISTS PARTITION"]
  db["repository.save(toStaffAuditEvent / toPrisonerAuditEvent)"]
  tel["telemetryClient.trackEvent(type.description, toMap(includeDetails))"]
  start --> flag
  flag -->|"true"| s3 --> part --> db
  flag -->|"false"| db
  db --> tel
```

- When S3 is enabled, the UUID is assigned **before** the DB save. The Postgres row and the S3 object then share an id; JPA `@GeneratedValue` keeps a pre-set id.
- The S3 write and the partition DDL happen before the DB insert, all within the listener thread. A failure in any step fails the message, so it will be retried. A retry after a successful S3 write produces a fresh UUID and therefore a second S3 object. The code has no deduplication.
- `PersonOnProbationAuditService` has the S3 block commented out and writes only to Postgres.
- Telemetry event names are `hmpps-audit`, `hmpps-prisoner-audit` and `hmpps-person-on-probation-audit`. `details` is included only when `hmpps.applicationinsights.auditEventDetails` is true, which is the case in dev only (`values-dev.yaml:19`).

## Read side of the services

The same services back the REST layer (see [Query API](components/query-api.md)):

- `findPage(pageable, AuditFilterDto)` runs the repository JPQL `findPage`, where every filter is optional (`jpa/StaffAuditRepository.kt:38-63`). Filter values are logged through `SafeLogSanitizer.sanitize`, which escapes control characters to prevent log injection.
- `findAll()` sorts by `when` DESC. No controller exposes it.
- `triggerQuery` and `getQueryResults` delegate to `AuditAthenaClient` (see [S3 and Athena archive](components/athena-archive.md)).

## Publishing back to the queues: AuditQueueService

`AuditQueueService` (`services/AuditQueueService.kt`) resolves the three audit queues lazily through `HmppsQueueService.findByQueueId`. It sends:

- `sendAuditAuditEvent(what, details)`. A self-audit event with `who` set to the JWT principal (or `anonymous`) and `service` set to `spring.application.name` (`hmpps-audit-api`), sent to the **staff** queue.
- `sendAuditEvent`, `sendPrisonerAuditEvent` and `sendPersonOnProbationAuditEvent`, used by the deprecated inserts and the integration-test controller.

The prisoner and person-on-probation sends use the staff queue's `auditSqsClient` with the other queue's URL (`AuditQueueService.kt:63-81`). This works when all queues share an account and region.

## User identity ingestion

`UserService.saveNewUserDetails` runs in one transaction. It rejects the event with `UserAlreadyExistsException` if any `auth_user_id`, `auth_email_address` or `auth_username` row already holds the same value. Otherwise it creates one `audit_user` and one row in each of the three child tables. A duplicate therefore fails the message, which is retried and eventually reaches the users DLQ. No REST endpoint reads these tables. What consumes them was not determined from the repository. See [Data model](../data-model.md).
