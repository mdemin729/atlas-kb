---
title: Glossary
summary: Domain terms and project-specific names used in hmpps-audit-api - HMPPS, audit event types, PoP, roles, queue ids, self-audit, consolidation, partitions and profiles.
order: 100
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/listeners/model/AuditEventType.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/listeners/model/AuditEvent.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/AuditAthenaClient.kt
  - src/main/resources/application.yml
---

# Glossary

| Term | Meaning |
|---|---|
| **HMPPS** | His Majesty's Prison and Probation Service. The package prefix is `uk.gov.justice.digital.hmpps`. |
| **DPS** | Digital Prison Services. Queue names are prefixed `Digital-Prison-Services-<env>-`, and the Helm `productId` is `DPS018`. |
| **Audit event** | One record of "who did what, when, to which subject, in which service" (`AuditEvent`). |
| **`what` / `when` / `who`** | Event name, timestamp (DB column `occurred`) and acting user. |
| **Subject (`subjectId`, `subjectType`)** | The thing acted upon, e.g. a person. `subjectType` defaults to `NOT_APPLICABLE`. |
| **`service`** | The producing service's name. Used for Athena service-scoped authorisation. |
| **`operationId`** | Application Insights operation / W3C trace id, taken from `traceparent` when absent. |
| **`AuditEventType`** | `STAFF`, `PRISONER` or `PERSON_ON_PROBATION`. Selects the queue, schema, bucket and Athena table. |
| **Staff audit** | Events about actions by staff users. The original stream and the default. REST at `/audit`, schema `staff`. |
| **Prisoner audit** | Events about prisoners. REST at `/audit/prisoner`, schema `prisoner`. |
| **PoP / Person on Probation** | Events about people on probation. Postgres only, with no S3 or Athena. REST at `/audit/persononprobation`. |
| **Queue id** | The `hmpps-sqs` logical name (`auditqueue`, `prisonerauditqueue`, `persononprobationauditqueue`, `auditusersqueue`). It maps to real queue names through `HMPPS_SQS_QUEUES_<ID>_QUEUE_NAME`. |
| **DLQ** | Dead-letter queue. Each queue has one, and messages are retried from it every 10 minutes by `queue-housekeeping-cronjob`. |
| **Self-audit ("audit audit")** | The events the API publishes about its own read endpoints (`AUDIT_GET_ALL_PAGED`, `AUDIT_GET_BY_USER`) via `sendAuditAuditEvent`. |
| **`ROLE_AUDIT`, `ROLE_PRISONER_AUDIT`, `ROLE_PERSON_ON_PROBATION_AUDIT`** | Roles needed to read each stream. |
| **`ROLE_QUERY_AUDIT__<SERVICE>`** | Grants Athena visibility of events from `<service>` (lowercased, `_` changed to `-`). `ROLE_QUERY_AUDIT__ALL_SERVICES` grants all. |
| **`ROLE_AUDIT_INTEGRATION_TEST`** | Role for `/internal/integration-test/**` and `/internal/dev-testing/**`. |
| **`ROLE_AUDIT_API_QUEUE_ADMIN`** | Role for the library's `/queue-admin/*` endpoints. |
| **Athena / Glue** | AWS serverless SQL over S3 and its metadata catalog. Tables are partitioned by `year`, `month`, `day` and `user`. |
| **Partition** | One S3 prefix `year=/month=/day=/user=/`, registered with `ALTER TABLE … ADD PARTITION` or `MSCK REPAIR TABLE`. |
| **Partition repair** | `MSCK REPAIR TABLE`, which makes Athena discover partitions already present in S3. |
| **Consolidation** | The feature-flagged job that writes one Parquet file per type per UTC day, built from Postgres. |
| **Parquet / Avro schema** | The columnar file format for the S3 archive, described by `audit_event.avsc`. |
| **`saveToS3Bucket`** | Flag (`SAVE_TO_S3_BUCKET`) for the per-event S3 and partition path. Off in all Helm environments. |
| **`aws-testing` profile** | Spring profile active only in the deployed dev environment. Not to be confused with the local `dev` profile. |
| **LocalStack** | Local AWS emulator used for SQS and S3 in development and CI. |
| **hmpps-auth** | The HMPPS OAuth2 authorisation server that issues the JWTs this API validates. |
