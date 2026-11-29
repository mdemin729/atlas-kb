---
title: Architecture
summary: C4-style view of hmpps-audit-api - context, containers and components, the three audit streams, key design decisions, and how the package layout maps to them.
order: 10
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/HmppsAuditApi.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/listeners/HMPPSAuditListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/services/AuditServiceFactory.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/config/AthenaPropertiesConfig.kt
  - src/main/resources/application.yml
  - helm_deploy/hmpps-audit-api/values.yaml
  - build.gradle.kts
---

# Architecture

`hmpps-audit-api` is a single Spring Boot (Kotlin) service in the HMPPS (His Majesty's Prison and Probation Service) estate. Other services publish audit events to SQS queues. This service consumes them, stores each one in PostgreSQL, and can also archive them to S3 as Parquet for querying with AWS Athena. It also serves authenticated REST endpoints for searching the stored events.

## Context view

```mermaid
flowchart LR
  producers["HMPPS services<br/>(audit event producers)"]
  authsvc["hmpps-auth<br/>(OAuth2 / JWKS)"]
  clients["Audit consumers<br/>(UIs, ops, CI tests)"]
  subgraph aws["AWS (Cloud Platform)"]
    sqs["SQS queues<br/>audit / prisoner / pop / users"]
    rds[("RDS PostgreSQL<br/>staff, prisoner, person_on_probation")]
    s3[("S3 audit buckets<br/>Parquet files")]
    athena["Athena + Glue catalog"]
  end
  appins["Azure Application Insights"]
  api["hmpps-audit-api"]

  producers -->|"send AuditEvent JSON"| sqs
  sqs -->|"@SqsListener"| api
  api -->|"JPA insert / query"| rds
  api -->|"PutObject parquet"| s3
  api -->|"StartQueryExecution"| athena
  athena -->|"reads"| s3
  clients -->|"HTTPS + JWT"| api
  api -->|"JWKS"| authsvc
  api -->|"customEvent per audit"| appins
```

- **Producers** send JSON `AuditEvent` messages to one of four SQS queues. The producing services are not named in this repository. Every producer of an `AuditEvent` sets the `service` field itself (see `listeners/model/AuditEvent.kt`).
- **hmpps-auth** issues the JWTs that callers present. The service validates them against `${oauth.endpoint.url}/.well-known/jwks.json` (`application.yml:32`).
- **Clients** of the REST API need roles such as `ROLE_AUDIT` or `ROLE_PRISONER_AUDIT`. See [Query API](components/query-api.md).

## Container / component view

The repository builds one deployable: the Docker image `ghcr.io/ministryofjustice/hmpps-audit-api`. Helm deploys it with 4 replicas in prod (`helm_deploy/hmpps-audit-api/values.yaml`). The chart also defines a Kubernetes CronJob, `queue-housekeeping-cronjob`, which calls the app's DLQ retry endpoint every 10 minutes (`helm_deploy/hmpps-audit-api/templates/housekeeping-cronjob.yaml`).

```mermaid
flowchart TD
  subgraph app["hmpps-audit-api (Spring Boot)"]
    listeners["listeners<br/>HMPPSAuditListener, HMPPSUserListener"]
    resources["resource<br/>Staff/Prisoner/PoP AuditResource,<br/>PartitionRepairController, internal test controllers"]
    factory["AuditServiceFactory"]
    services["Staff/Prisoner/PersonOnProbation<br/>AuditService"]
    userSvc["UserService"]
    queueSvc["AuditQueueService"]
    athenaClient["AuditAthenaClient,<br/>AthenaPartitionRepairService"]
    s3Client["AuditS3Client + AuditParquetWriter"]
    consolidation["AuditConsolidationService<br/>+ AuditConsolidationWriter"]
    jpa["jpa repositories"]
  end
  listeners --> factory --> services
  listeners --> userSvc --> jpa
  resources --> services
  resources --> queueSvc
  resources --> consolidation
  services --> jpa
  services --> s3Client
  services --> athenaClient
  consolidation --> jpa
  consolidation --> s3Client
```

| Component | Responsibility | Page |
|---|---|---|
| Listeners + per-type audit services | Consume SQS messages, normalise them, write to Postgres, optionally S3/Athena, emit telemetry | [Event ingestion](components/ingestion.md) |
| REST resources | Paged Postgres search, Athena query trigger/poll, deprecated direct insert, self-auditing | [Query API](components/query-api.md) |
| S3/Athena archive | Per-event Parquet files, Glue partitions, parameterised Athena queries, `MSCK REPAIR` | [S3 and Athena archive](components/athena-archive.md) |
| Consolidation | Writes one Parquet file per day per audit type from Postgres to S3 (feature-flagged) | [Daily consolidation](components/consolidation.md) |
| JPA / Flyway | Three schemas with identical `audit_event` tables plus user-identity tables | [Data model](data-model.md) |

## The three audit streams

Almost every layer is split by `AuditEventType` (`listeners/model/AuditEventType.kt`):

| `AuditEventType` | Telemetry event name | SQS queue id | DB schema | REST prefix | Athena |
|---|---|---|---|---|---|
| `STAFF` | `hmpps-audit` | `auditqueue` | `staff` | `/audit` | yes |
| `PRISONER` | `hmpps-prisoner-audit` | `prisonerauditqueue` | `prisoner` | `/audit/prisoner` | yes |
| `PERSON_ON_PROBATION` | `hmpps-person-on-probation-audit` | `persononprobationauditqueue` | `person_on_probation` | `/audit/persononprobation` | no (blank properties) |

`AuditServiceFactory` maps a type to its service. `AthenaPropertiesFactory` maps a type to its bucket, database, table, workgroup and output location. The person-on-probation properties are deliberately empty strings (`config/AthenaPropertiesConfig.kt:45-54`). Its S3 path and its Athena query endpoints are commented out, with the note "kept for when they demand it".

A fourth queue, `auditusersqueue`, carries `CREATE_USER` events. These populate the user-identity tables (`listeners/HMPPSUserListener.kt`).

## Key design decisions

- **Queue-first ingestion.** The POST insert endpoints are `@Deprecated` and hidden from OpenAPI. They do not write to the database. They re-publish the event to the matching SQS queue (`resource/StaffAuditResource.kt:60-74`). Every write therefore goes through the same listener path and gains SQS retry/DLQ semantics from `hmpps-sqs-spring-boot-starter`.
- **Self-auditing.** Each read endpoint first sends an audit event about itself (`AUDIT_GET_ALL_PAGED` or `AUDIT_GET_BY_USER`) to the staff audit queue via `AuditQueueService.sendAuditAuditEvent`. `who` is the JWT principal and `service` is `hmpps-audit-api`.
- **Postgres as the always-on store, S3/Athena as optional long-term archive.** The per-event S3 write is gated by `hmpps.repository.saveToS3Bucket` (env `SAVE_TO_S3_BUCKET`). The Helm values set it to `false` in dev, preprod and prod (`helm_deploy/values-*.yaml`). The newer daily consolidation job builds S3 files from Postgres instead. It is gated by `hmpps.audit.consolidation.enabled` and is enabled only through the `aws-testing` profile in dev (`application-aws-testing.yaml`).
- **Service-scoped Athena authorisation.** Callers of the Athena query endpoints see only events whose `service` matches a role `ROLE_QUERY_AUDIT__<SERVICE>`. `ROLE_QUERY_AUDIT__ALL_SERVICES` lifts the restriction (`services/AuditAthenaClient.kt:218-227`).
- **SQL-injection hardening.** User-supplied Athena filters use `?` execution parameters. The partition DDL, which cannot be parameterised, escapes single quotes (`AuditAthenaClient.kt:78-100`). Log arguments pass through `SafeLogSanitizer`.
- **Vendor-specific migrations.** Flyway loads `db/audit` together with `db/audit_{vendor}`. Shared DDL lives once, and table DDL lives in separate H2 and PostgreSQL variants (`application.yml:19-26`).

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/.../hmppsauditapi/HmppsAuditApi.kt` | Entry point; `@EnableScheduling` for partition-repair crons |
| `.../config/` | AWS clients, Athena properties, consolidation executor, security, OpenAPI, telemetry, error handler |
| `.../listeners/` | `@SqsListener` classes and the `AuditEvent` message model |
| `.../services/` | Per-type audit services, Athena/S3 clients, Parquet writer, consolidation, queue publisher, user service |
| `.../resource/` | REST controllers, DTOs, Swagger annotations |
| `.../jpa/` | Spring Data repositories and entities |
| `.../model/` | Request/response DTOs and the `@ValidAuditQueryRequest` validator |
| `src/main/resources/db/` | Flyway migrations (`audit`, `audit_h2`, `audit_postgresql`) |
| `src/main/resources/audit_event.avsc` | Avro schema used for all Parquet files |
| `helm_deploy/` | Helm chart (`generic-service` based) and per-environment values |
| `scripts/query-audit-events/` | Ad-hoc shell script that runs Athena queries using the AWS CLI |
| `.github/workflows/` | CI/CD and security scanning |
