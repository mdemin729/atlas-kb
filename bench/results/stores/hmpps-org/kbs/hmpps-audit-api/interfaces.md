---
title: Interfaces
summary: Everything crossing the hmpps-audit-api boundary - REST endpoints and roles, SQS queues consumed, Postgres/S3/Athena stores, hmpps-auth, packages and required config.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/StaffAuditResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/PrisonerAuditResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/PersonOnProbationAuditResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/PartitionRepairController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/AuditIntegrationTestController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/AuditConsolidationController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/DevTestingController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/listeners/HMPPSAuditListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/listeners/HMPPSUserListener.kt
  - src/main/resources/application.yml
  - helm_deploy/hmpps-audit-api/values.yaml
  - helm_deploy/values-prod.yaml
  - build.gradle.kts
provides:
  - kind: http-endpoint
    name: "POST /audit/paged"
    note: Paged staff audit search in Postgres; ROLE_AUDIT
  - kind: http-endpoint
    name: "POST /audit"
    note: Deprecated; re-publishes staff event to audit queue; ROLE_AUDIT + SCOPE_write
  - kind: http-endpoint
    name: "POST /audit/query"
    note: Starts Athena query for STAFF events; ROLE_AUDIT + SCOPE_read
  - kind: http-endpoint
    name: "GET /audit/query/{queryExecutionId}"
    note: Polls Athena staff query and returns results; ROLE_AUDIT
  - kind: http-endpoint
    name: "POST /audit/prisoner/paged"
    note: Paged prisoner audit search; ROLE_PRISONER_AUDIT
  - kind: http-endpoint
    name: "POST /audit/prisoner"
    note: Deprecated; re-publishes to prisoner audit queue
  - kind: http-endpoint
    name: "POST /audit/prisoner/query"
    note: Starts Athena query for PRISONER events; ROLE_PRISONER_AUDIT + SCOPE_read
  - kind: http-endpoint
    name: "GET /audit/prisoner/query/{queryExecutionId}"
    note: Polls Athena prisoner query
  - kind: http-endpoint
    name: "POST /audit/persononprobation/paged"
    note: Paged person-on-probation search; ROLE_PERSON_ON_PROBATION_AUDIT
  - kind: http-endpoint
    name: "POST /audit/persononprobation"
    note: Deprecated; re-publishes to person-on-probation queue
  - kind: http-endpoint
    name: "POST /audit/{auditEventType}/partition-repair"
    note: Runs MSCK REPAIR TABLE on the type's Athena table; ROLE_AUDIT
  - kind: http-endpoint
    name: "GET /audit/query/partition-repair/{queryExecutionId}"
    note: Status of a partition repair query; ROLE_AUDIT
  - kind: http-endpoint
    name: "POST /internal/integration-test/audit-event/{auditEventType}"
    note: Environment smoke test; ROLE_AUDIT_INTEGRATION_TEST
  - kind: http-endpoint
    name: "POST /internal/integration-test/query/{auditEventType}/{who}"
    note: Environment smoke test query trigger
  - kind: http-endpoint
    name: "GET /internal/integration-test/query/{auditEventType}/{queryExecutionId}"
    note: Environment smoke test query poll
  - kind: http-endpoint
    name: "POST /internal/integration-test/assertion/{queryExecutionId}"
    note: Environment smoke test assertion against Athena results
  - kind: http-endpoint
    name: "POST /internal/integration-test/{auditEventType}/consolidations"
    note: Queues daily consolidation job; date query param; ROLE_AUDIT_INTEGRATION_TEST
  - kind: http-endpoint
    name: "POST /internal/dev-testing/consolidation/{auditEventType}/test-events"
    note: aws-testing profile only
  - kind: http-endpoint
    name: "POST /internal/dev-testing/consolidation/{auditEventType}/assertion"
    note: aws-testing profile only
  - kind: http-endpoint
    name: "PUT /queue-admin/retry-all-dlqs"
    note: From hmpps-sqs library; unauthenticated in-cluster, blocked at ingress
  - kind: http-endpoint
    name: "PUT /queue-admin/retry-dlq/{dlqName}"
    note: From hmpps-sqs library; ROLE_AUDIT_API_QUEUE_ADMIN
  - kind: http-endpoint
    name: "PUT /queue-admin/purge-queue/{queueName}"
    note: From hmpps-sqs library; ROLE_AUDIT_API_QUEUE_ADMIN
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /info"
  - kind: datastore
    name: "staff.audit_event"
  - kind: datastore
    name: "prisoner.audit_event"
  - kind: datastore
    name: "person_on_probation.audit_event"
  - kind: datastore
    name: "staff.audit_user"
  - kind: service
    name: "hmpps-audit-api"
    note: Kubernetes service name, ingress audit-api.hmpps.service.justice.gov.uk
  - kind: service
    name: "ghcr.io/ministryofjustice/hmpps-audit-api"
    note: Container image
consumes:
  - kind: topic
    name: "Digital-Prison-Services-prod-hmpps_audit_queue"
    note: Staff audit queue (queue id auditqueue); also published to by this service
  - kind: topic
    name: "Digital-Prison-Services-prod-hmpps_audit_dlq"
  - kind: topic
    name: "Digital-Prison-Services-prod-hmpps_prisoner_audit_queue"
    note: Queue id prisonerauditqueue
  - kind: topic
    name: "Digital-Prison-Services-prod-hmpps_prisoner_audit_dlq"
  - kind: topic
    name: "Digital-Prison-Services-prod-hmpps_person_on_probation_audit_queue"
    note: Queue id persononprobationauditqueue
  - kind: topic
    name: "Digital-Prison-Services-prod-hmpps_person_on_probation_audit_dlq"
  - kind: topic
    name: "Digital-Prison-Services-prod-hmpps_audit_users_queue"
    note: Queue id auditusersqueue; CREATE_USER events
  - kind: topic
    name: "Digital-Prison-Services-prod-hmpps_audit_users_dlq"
  - kind: service
    name: "hmpps-auth"
    note: JWKS for JWT validation; http://hmpps-auth.hmpps-auth-prod.svc.cluster.local/auth
  - kind: service
    name: "ghcr.io/ministryofjustice/hmpps-devops-tools"
    note: Image used by the DLQ housekeeping CronJob
  - kind: datastore
    name: "hmpps-audit-rds-secret"
    note: RDS PostgreSQL instance credentials secret
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-data-jpa"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-flyway"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-oauth2-resource-server"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-security"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-webflux"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-webclient"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
  - kind: package
    name: "software.amazon.awssdk:s3"
  - kind: package
    name: "software.amazon.awssdk:athena"
  - kind: package
    name: "org.apache.parquet:parquet-avro"
  - kind: package
    name: "org.apache.avro:avro"
  - kind: package
    name: "org.apache.hadoop:hadoop-client"
  - kind: package
    name: "org.apache.commons:commons-lang3"
  - kind: package
    name: "org.postgresql:postgresql"
  - kind: package
    name: "org.flywaydb:flyway-database-postgresql"
---

# Interfaces

This page lists everything that crosses the `hmpps-audit-api` boundary. For request and response shapes and the authorisation rules, see [Query API](components/query-api.md). For the queue message format, see [Event ingestion](components/ingestion.md).

## Provides

### HTTP endpoints

All controllers live in `src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/`. Except where noted, a caller needs a JWT issued by hmpps-auth.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /audit/paged` | Body `AuditFilterDto`; Spring `Pageable` query params (default size 100). Returns `Page<AuditDto>` from `staff.audit_event`. `ROLE_AUDIT` | `resource/StaffAuditResource.kt:41-58` |
| http-endpoint | `POST /audit` | Deprecated, hidden. Body `AuditEvent`; fills `operationId` from the `traceparent` header if absent and publishes to the staff queue. 202. `ROLE_AUDIT` + `SCOPE_write` | `resource/StaffAuditResource.kt:60-74` |
| http-endpoint | `POST /audit/query` | Body `AuditQueryRequest` with `auditEventType` set to `STAFF`. Starts an Athena query and returns `AuditQueryResponse` (QUEUED). `ROLE_AUDIT` + `SCOPE_read` | `resource/StaffAuditResource.kt:76-95` |
| http-endpoint | `GET /audit/query/{queryExecutionId}` | Returns the Athena state, plus results once `SUCCEEDED`. `ROLE_AUDIT` | `resource/StaffAuditResource.kt:97-113` |
| http-endpoint | `POST /audit/prisoner/paged` | As `/audit/paged` against `prisoner.audit_event`. `ROLE_PRISONER_AUDIT` | `resource/PrisonerAuditResource.kt:41-58` |
| http-endpoint | `POST /audit/prisoner` | Deprecated. Publishes to the prisoner queue. `ROLE_PRISONER_AUDIT` + `SCOPE_write` | `resource/PrisonerAuditResource.kt:60-75` |
| http-endpoint | `POST /audit/prisoner/query` | Athena query, `auditEventType` must be `PRISONER`. `ROLE_PRISONER_AUDIT` + `SCOPE_read` | `resource/PrisonerAuditResource.kt:77-96` |
| http-endpoint | `GET /audit/prisoner/query/{queryExecutionId}` | Polls the prisoner query. `ROLE_PRISONER_AUDIT` | `resource/PrisonerAuditResource.kt:98-114` |
| http-endpoint | `POST /audit/persononprobation/paged` | As `/audit/paged` against `person_on_probation.audit_event`. `ROLE_PERSON_ON_PROBATION_AUDIT` | `resource/PersonOnProbationAuditResource.kt:35-52` |
| http-endpoint | `POST /audit/persononprobation` | Deprecated. Publishes to the person-on-probation queue | `resource/PersonOnProbationAuditResource.kt:54-69` |
| http-endpoint | `POST /audit/{auditEventType}/partition-repair` | Runs `MSCK REPAIR TABLE` on the type's Athena table. `ROLE_AUDIT` | `resource/PartitionRepairController.kt:22-26` |
| http-endpoint | `GET /audit/query/partition-repair/{queryExecutionId}` | Status of a repair query. `ROLE_AUDIT` | `resource/PartitionRepairController.kt:28-32` |
| http-endpoint | `POST /internal/integration-test/audit-event/{auditEventType}` | Creates and publishes a synthetic event (`STAFF`/`PRISONER`), sleeps 10 s, returns it. `ROLE_AUDIT_INTEGRATION_TEST` | `resource/AuditIntegrationTestController.kt:38-49` |
| http-endpoint | `POST /internal/integration-test/query/{auditEventType}/{who}` | Starts an Athena query for today's events by `who` | `resource/AuditIntegrationTestController.kt:51-63` |
| http-endpoint | `GET /internal/integration-test/query/{auditEventType}/{queryExecutionId}` | Polls that query | `resource/AuditIntegrationTestController.kt:65-70` |
| http-endpoint | `POST /internal/integration-test/assertion/{queryExecutionId}` | Body is the expected `AuditEvent`. 200 if found in the Athena results, else 500 | `resource/AuditIntegrationTestController.kt:72-114` |
| http-endpoint | `POST /internal/integration-test/{auditEventType}/consolidations?date=YYYY-MM-DD` | Queues the daily consolidation job. 202, 503 if disabled or busy, 400 if the type is not enabled. `ROLE_AUDIT_INTEGRATION_TEST` | `resource/AuditConsolidationController.kt` |
| http-endpoint | `POST /internal/dev-testing/consolidation/{auditEventType}/test-events` | `aws-testing` profile only. Inserts 10 test events on a random date before 2023 | `resource/DevTestingController.kt:66-85` |
| http-endpoint | `POST /internal/dev-testing/consolidation/{auditEventType}/assertion` | `aws-testing` profile only. Downloads the consolidated file, compares it and cleans up | `resource/DevTestingController.kt:87-114` |
| http-endpoint | `PUT /queue-admin/retry-all-dlqs` | Provided by `hmpps-sqs-spring-boot-starter`. Explicitly unauthenticated (`config/ResourceServerConfiguration.kt`), denied at the ingress (`values.yaml:19-22`), called by the in-cluster CronJob | `helm_deploy/hmpps-audit-api/templates/housekeeping-cronjob.yaml` |
| http-endpoint | `PUT /queue-admin/retry-dlq/{dlqName}`, `PUT /queue-admin/purge-queue/{queueName}` | Library-provided queue admin. Role `ROLE_AUDIT_API_QUEUE_ADMIN` (`hmpps.sqs.queueAdminRole`). Other library endpoints may exist but are not exercised here | `application.yml:117`, `src/test/.../integration/queues/RetryDlqTest.kt` |
| http-endpoint | `GET /health`, `GET /info` (with probes) | Actuator at base path `/`. `HealthInfo` adds `version` | `application.yml:73-89`, `health/HealthInfo.kt` |

Swagger UI and API docs are disabled by default and switched on in dev only (`SPRINGDOC_SWAGGER-UI_ENABLED` in `helm_deploy/values-dev.yaml`).

### Data stores and deployables

| Kind | Name | Details | Evidence |
|---|---|---|---|
| datastore | `staff.audit_event`, `prisoner.audit_event`, `person_on_probation.audit_event` | Owned tables, Flyway-managed | `src/main/resources/db/audit_postgresql/` |
| datastore | `staff.audit_user`, `staff.auth_user_id`, `staff.auth_email_address`, `staff.auth_username` | User-identity tables | `db/audit/V1_3__add_user_tables.sql` |
| datastore | S3 Parquet objects `year=/month=/day=/user=/<id>.parquet` and `<type>/year=/month=/day=/audit-events.parquet` | Written to the audit buckets; layout documented in [S3 and Athena archive](components/athena-archive.md) | `services/AuditS3Client.kt:66-70`, `services/AuditConsolidationService.kt:71` |
| service | `hmpps-audit-api` | K8s service and ingress hosts `audit-api.hmpps.service.justice.gov.uk`, `audit-api-preprod...`, `audit-api-dev...` | `helm_deploy/values-*.yaml` |
| service | `ghcr.io/ministryofjustice/hmpps-audit-api` | Container image | `helm_deploy/hmpps-audit-api/values.yaml:10` |

## Consumes

### Queues

| Kind | Name | Details | Evidence |
|---|---|---|---|
| topic | `Digital-Prison-Services-<env>-hmpps_audit_queue` (+ `_dlq`) | Queue id `auditqueue`; staff `AuditEvent`s. The service also **publishes** its own self-audit events and deprecated-endpoint inserts here | `listeners/HMPPSAuditListener.kt:21`, `services/AuditQueueService.kt:21-61`, `helm_deploy/values-prod.yaml:19-21` |
| topic | `Digital-Prison-Services-<env>-hmpps_prisoner_audit_queue` (+ `_dlq`) | Queue id `prisonerauditqueue` | `HMPPSAuditListener.kt:32`, `values-prod.yaml:22-24` |
| topic | `Digital-Prison-Services-<env>-hmpps_person_on_probation_audit_queue` (+ `_dlq`) | Queue id `persononprobationauditqueue` | `HMPPSAuditListener.kt:44`, `values-prod.yaml:25-27` |
| topic | `Digital-Prison-Services-<env>-hmpps_audit_users_queue` (+ `_dlq`) | Queue id `auditusersqueue`; `{"eventType":"CREATE_USER","userId","username","emailAddress"}` | `listeners/HMPPSUserListener.kt`, `values-prod.yaml:28-30` |

The queue names above come from the Prometheus alert mappings. The app reads the real names at runtime from Kubernetes secrets such as `sqs-audit-queue-secret` (`values.yaml:60-97`).

### Services, stores and AWS

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` | `OAUTH_ENDPOINT_URL`, e.g. `http://hmpps-auth.hmpps-auth-prod.svc.cluster.local/auth`; JWKS at `/.well-known/jwks.json` | `application.yml:32`, `helm_deploy/values-prod.yaml:11` |
| datastore | RDS PostgreSQL (`hmpps-audit-rds-secret`) | `jdbc:postgresql://${DATABASE_ENDPOINT}/${DATABASE_NAME}?sslmode=verify-full` | `application.yml:38`, `values.yaml:55-59` |
| datastore | S3 audit buckets | `HMPPS_S3_AUDIT_BUCKET_NAME` (secret `s3-output`), `HMPPS_S3_PRISONER_AUDIT_BUCKET_NAME` (secret `hmpps-prisoner-audit-s3`) | `application.yml:103-105`, `values.yaml:68-84` |
| service | AWS Athena / Glue | Database, table, workgroup and output location from secrets `glue-database-name`, `glue-catalog-table-name`, `athena-workgroup-secret`, `athena-output-location-secret` | `config/AthenaPropertiesConfig.kt`, `values.yaml:70-77` |
| service | Azure Application Insights | Java agent in the image; `TelemetryClient.trackEvent` per audit event | `Dockerfile:19-25`, `config/ApplicationInsightsConfiguration.kt` |
| service | `ghcr.io/ministryofjustice/hmpps-devops-tools` | Image for `queue-housekeeping-cronjob` | `templates/housekeeping-cronjob.yaml:19` |

### Packages (runtime)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | HMPPS auth DSL (`ResourceServerConfigurationCustomizer`, `AuthAwareAuthenticationToken`) | `build.gradle.kts:35` |
| package | `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` | `HmppsQueueService`, `@SqsListener` factory, queue-admin endpoints | `build.gradle.kts:43` |
| package | Spring Boot starters (data-jpa, flyway, oauth2-resource-server, security, webclient, webflux), `org.springdoc:springdoc-openapi-starter-webmvc-ui` | Web, persistence and security | `build.gradle.kts:36-44` |
| package | `software.amazon.awssdk:s3`, `software.amazon.awssdk:athena` | AWS SDK v2 clients | `build.gradle.kts:51-52` |
| package | `org.apache.parquet:parquet-avro`, `org.apache.avro:avro`, `org.apache.hadoop:hadoop-client` | Parquet writing (Hadoop `Configuration` required) | `build.gradle.kts:53-68` |
| package | `org.postgresql:postgresql`, `org.flywaydb:flyway-database-postgresql`, `com.h2database:h2` | JDBC drivers (runtimeOnly) | `build.gradle.kts:74-77` |

### Required configuration (environment variables)

| Name | Purpose | Evidence |
|---|---|---|
| `DATABASE_ENDPOINT`, `DATABASE_NAME`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` | Postgres | `values.yaml:55-59` |
| `OAUTH_ENDPOINT_URL` | hmpps-auth base URL | `values-*.yaml` |
| `HMPPS_SQS_QUEUES_<ID>_QUEUE_NAME` / `_DLQ_NAME` for `AUDITQUEUE`, `AUDITUSERSQUEUE`, `PRISONERAUDITQUEUE`, `PERSONONPROBATIONAUDITQUEUE` | Queue bindings | `values.yaml:60-97` |
| `HMPPS_S3_AUDIT_BUCKET_NAME`, `HMPPS_S3_PRISONER_AUDIT_BUCKET_NAME` | S3 buckets | `application.yml:104-105` |
| `HMPPS_GLUE_DATABASE_NAME`, `HMPPS_GLUE_TABLE_NAME`, `HMPPS_ATHENA_WORKGROUP_NAME`, `HMPPS_ATHENA_OUTPUT_LOCATION` | Athena (used for **both** staff and prisoner, see note) | `application.yml:94-102` |
| `SAVE_TO_S3_BUCKET` | Enables the per-event S3 + partition path | `application.yml:128` |
| `AUDIT_CONSOLIDATION_ENABLED`, `AUDIT_CONSOLIDATION_ENABLED_TYPES` | Consolidation feature flag (default `false` / `STAFF`) | `application.yml:131-133` |
| `APPLICATIONINSIGHTS_AUDIT_EVENT_DETAILS` | Include `details` in telemetry | `application.yml:135` |
| `APPLICATIONINSIGHTS_CONNECTION_STRING`, `APPLICATIONINSIGHTS_CONFIGURATION_FILE` | Telemetry agent | `values.yaml:53-54`, `values-prod.yaml:12` |

**Note on prisoner Athena settings:** Helm injects `HMPPS_PRISONER_AUDIT_GLUE_DATABASE_NAME`, `HMPPS_PRISONER_AUDIT_GLUE_TABLE_NAME`, `HMPPS_PRISONER_AUDIT_ATHENA_WORKGROUP_NAME` and `HMPPS_PRISONER_AUDIT_ATHENA_OUTPUT_LOCATION` (`values.yaml:85-92`). However, `application.yml:99-102` binds `aws.athena.prisoner*` to the staff `HMPPS_GLUE_*` / `HMPPS_ATHENA_*` variables. As written, the prisoner variables are not read by any configuration in the repository, so prisoner Athena queries use the staff database and table. Only the bucket name differs.
