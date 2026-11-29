---
title: Runtime flows
summary: Sequence diagrams for the main scenarios - ingesting an audit event from SQS, paged search with self-audit, the asynchronous Athena query lifecycle, DLQ housekeeping, and the post-deploy environment test.
order: 80
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/listeners/HMPPSAuditListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/StaffAuditService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/AuditAthenaClient.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/StaffAuditResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/AuditIntegrationTestController.kt
  - helm_deploy/hmpps-audit-api/templates/housekeeping-cronjob.yaml
  - .github/workflows/environment_integration_test.yml
---

# Runtime flows

The daily consolidation job has its own sequence diagram in [Daily consolidation](components/consolidation.md#execution-model).

## 1. Ingesting a staff audit event

```mermaid
sequenceDiagram
  participant prod as Producer service
  participant sqs as SQS auditqueue
  participant lis as HMPPSAuditListener
  participant svc as StaffAuditService
  participant s3 as AuditS3Client
  participant ath as AuditAthenaClient
  participant pg as Postgres staff.audit_event
  participant ai as App Insights
  prod->>sqs: SendMessage AuditEvent JSON
  sqs->>lis: onAuditEvent(message)
  lis->>lis: default subjectType, cleanse details
  lis->>svc: saveAuditEvent(event)
  opt saveToS3Bucket is true
    svc->>s3: save parquet year/month/day/user/id
    svc->>ath: ALTER TABLE ADD IF NOT EXISTS PARTITION
  end
  svc->>pg: INSERT audit_event
  svc->>ai: trackEvent hmpps-audit
  Note over sqs,lis: any exception means redelivery and eventually the DLQ
```

Prisoner events follow the same path on `prisonerauditqueue`. Person-on-probation events skip the optional S3 block. Details are in [Event ingestion](components/ingestion.md).

## 2. Paged search with self-audit

```mermaid
sequenceDiagram
  participant c as Client with ROLE_AUDIT
  participant r as StaffAuditResource
  participant q as AuditQueueService
  participant sqs as SQS auditqueue
  participant svc as StaffAuditService
  participant pg as Postgres
  c->>r: POST /audit/paged with AuditFilterDto
  r->>q: sendAuditAuditEvent AUDIT_GET_ALL_PAGED
  q->>sqs: SendMessage who=principal service=hmpps-audit-api
  r->>svc: findPage(pageable, filter)
  svc->>pg: JPQL findPage with optional filters
  pg-->>svc: Page of StaffAuditEvent
  svc-->>c: Page of AuditDto
```

The self-audit event is itself consumed later by flow 1, so every search leaves a record in `staff.audit_event`.

## 3. Athena query lifecycle

```mermaid
sequenceDiagram
  participant c as Client
  participant r as StaffAuditResource
  participant ac as AuditAthenaClient
  participant ath as AWS Athena
  c->>r: POST /audit/query with AuditQueryRequest
  r->>r: validate and check auditEventType is STAFF
  r->>ac: triggerQuery(filter, STAFF)
  ac->>ac: derive services from ROLE_QUERY_AUDIT__ roles
  ac->>ath: StartQueryExecution with execution parameters
  ath-->>ac: queryExecutionId
  ac-->>c: queryExecutionId, QUEUED, authorisedServices
  loop until SUCCEEDED or FAILED
    c->>r: GET /audit/query/queryExecutionId
    r->>ac: getAuditEventsQueryResults(id)
    ac->>ath: GetQueryExecution
    alt state is SUCCEEDED
      ac->>ath: GetQueryResults paged by nextToken
    end
    ac-->>c: state, executionTimeInMillis, results
  end
```

The client does the polling; the server never blocks on Athena. Both the trigger and each poll send an `AUDIT_GET_BY_USER` self-audit event (omitted from the diagram).

## 4. DLQ housekeeping

```mermaid
sequenceDiagram
  participant cron as queue-housekeeping-cronjob
  participant api as hmpps-audit-api service
  participant lib as hmpps-sqs queue admin
  participant dlq as DLQs
  participant q as Main queues
  cron->>api: PUT http://hmpps-audit-api/queue-admin/retry-all-dlqs
  api->>lib: unauthenticated path
  lib->>dlq: receive messages
  lib->>q: resend to main queue
```

The schedule is `*/10 * * * *`, or `*/10 7-20 * * 1-5` in dev, where the pods are also scaled down overnight (`scheduledDowntime`). The path is denied at the public ingress, so only in-cluster callers can reach it.

## 5. Post-deploy environment integration test

After each deploy to dev, preprod and prod, `pipeline.yml` runs `environment_integration_test.yml` for `STAFF` and then `PRISONER`:

```mermaid
sequenceDiagram
  participant gh as GitHub Actions runner
  participant auth as hmpps-auth token endpoint
  participant api as hmpps-audit-api
  participant ath as Athena
  gh->>auth: client_credentials token
  gh->>api: POST /internal/integration-test/audit-event/TYPE
  api->>api: publish synthetic event with random who TEST_XXXXX, sleep 10s
  api-->>gh: created AuditEvent
  loop up to 5 attempts
    gh->>api: POST /internal/integration-test/query/TYPE/who
    api->>ath: start query for today
    loop poll up to 36 times
      gh->>api: GET /internal/integration-test/query/TYPE/id
    end
    gh->>api: POST /internal/integration-test/assertion/id with expected event
    api-->>gh: 200 passed or 500 failed
  end
```

The test only passes if the event reaches Athena. In the per-event path that requires `SAVE_TO_S3_BUCKET=true`, yet every Helm values file in this repository sets it to `false`. How the event reaches Athena in those environments, for example through overrides outside this repository, was not determined from the repository.
