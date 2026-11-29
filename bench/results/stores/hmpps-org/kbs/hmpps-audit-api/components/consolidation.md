---
title: Daily consolidation
summary: The feature-flagged job that streams one UTC day of audit events from Postgres into a single Parquet file in S3, its single-slot executor, and the dev-only test harness.
order: 60
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/AuditConsolidationService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/AuditConsolidationWriter.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/config/AuditConsolidationConfig.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/AuditConsolidationController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/DevTestingController.kt
  - src/main/resources/application-aws-testing.yaml
  - src/main/resources/db/audit_postgresql/V1_7__add_audit_event_occurred_id_indexes.sql
---

# Daily consolidation

Consolidation is a newer alternative to the per-event S3 writes. It writes one Parquet file per audit type per day, built from the Postgres table. Because it reads from Postgres, it does not depend on `SAVE_TO_S3_BUCKET`.

## Enabling it

| Property | Env var | Default | dev (`aws-testing` profile) |
|---|---|---|---|
| `hmpps.audit.consolidation.enabled` | `AUDIT_CONSOLIDATION_ENABLED` | `false` | `true` |
| `hmpps.audit.consolidation.enabled-types` | `AUDIT_CONSOLIDATION_ENABLED_TYPES` | `STAFF` | `STAFF,PRISONER` |

`AuditConsolidationConfig` fails at startup if the flag is on and an enabled type has a blank S3 bucket. As a result, enabling `PERSON_ON_PROBATION` is rejected, because its bucket is `""`.

Preprod and prod set neither variable in Helm, so consolidation is off there.

## Triggering

The job has no scheduler. The only trigger is:

`POST /internal/integration-test/{auditEventType}/consolidations?date=YYYY-MM-DD`, which needs `ROLE_AUDIT_INTEGRATION_TEST` and returns `202 Accepted`.

What calls this in production, if anything, was not determined from the repository.

## Execution model

```mermaid
sequenceDiagram
  participant caller as Caller
  participant ctrl as AuditConsolidationController
  participant svc as AuditConsolidationService
  participant exec as auditConsolidationExecutor
  participant writer as AuditConsolidationWriter
  participant pg as Postgres
  participant s3 as S3 bucket
  caller->>ctrl: POST consolidations date=D
  ctrl->>svc: startConsolidationJob(type, D)
  svc->>svc: checkFeatureFlagEnabled
  svc->>exec: execute task
  alt pool and queue full
    exec-->>svc: TaskRejectedException
    svc-->>caller: 503 queue unavailable
  end
  svc-->>caller: 202 Accepted
  exec->>writer: write(type, D, tempFile)
  writer->>pg: stream WHERE occurred in [D, D+1) ORDER BY occurred, id
  writer->>writer: AuditParquetWriter to temp file
  exec->>s3: PutObject type/year=Y/month=M/day=D/audit-events.parquet
  exec->>exec: delete temp file
```

- **Single slot.** `auditConsolidationExecutor` is a `ThreadPoolTaskExecutor` with core=1, max=1 and queue=1. At most one job runs and one waits; a third request gets 503. The bean is `defaultCandidate = false`, so only the `@Qualifier` injection uses it.
- **Feature checks happen twice:** when the job is submitted, giving a 503 if disabled or a 400 if the type is not enabled, and again inside the task.
- **Failures are only logged.** The message reads "resubmit to retry". The caller never learns the outcome; the dev test harness polls S3 instead.
- **The writer streams.** `findAllByWhenGreaterThanEqualAndWhenLessThanOrderByWhenAscIdAsc` returns a `Stream` with fetch size 1000 and read-only hints. It runs in a `REQUIRES_NEW`, read-only, `REPEATABLE_READ` transaction, and each entity is detached after conversion to bound memory. Migration `V1_7` adds the `(occurred, id)` indexes this query relies on. It is created `concurrently`, which is why `spring.flyway.postgresql.transactional-lock` is `false`.
- **The day is a UTC day**, unlike the per-event S3 path, which uses the JVM default zone.
- **Overwrite semantics.** Re-running a date replaces the S3 object with the same key.

## Dev test harness (`DevTestingController`)

This controller exists only under the `aws-testing` profile (dev) and requires `ROLE_AUDIT_INTEGRATION_TEST`. It supports `STAFF` and `PRISONER`.

1. `POST /internal/dev-testing/consolidation/{type}/test-events` inserts 10 events directly into Postgres. Their `what` is `CONSOLIDATION_INTEGRATION_TEST`, `who` is `CONSOLIDATION_TEST`, and `correlationId` is a new `runId`. They get distinct millisecond timestamps on a random UTC date between 1900-01-01 and 2022-12-31, chosen so that real data never shares the day. The response is `{runId, date, events}`.
2. The caller then triggers the consolidation endpoint for that date.
3. `POST /internal/dev-testing/consolidation/{type}/assertion` with `{runId, date}` downloads the S3 file. It returns 404 if the file is not there yet. Otherwise it reads the Parquet, compares the run's events (ordered by `when`, `id`), and returns 200 on a match or 500 on a mismatch. It then deletes the run's DB rows. It deletes the S3 file only if the file contains exactly the run's events and nothing else.

`readme/maintenance.md` describes different temporary endpoints, `/internal/integration-test/STAFF/parquet-batches`. No such endpoints exist in the source at this commit, so that section of the readme appears to be out of date.
