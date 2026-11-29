---
title: Interfaces
summary: REST endpoints, SNS domain event, scheduled jobs and datastore provided by manage-offences-api, and the SDRS, prison-api, HMPPS Auth, S3 and PostgreSQL dependencies it consumes.
order: 20
provides:
  - kind: http-endpoint
    name: "GET /offences/code/{offenceCode}"
    note: Offences whose code starts with the given value
  - kind: http-endpoint
    name: "GET /offences/code/unique/{offenceCode}"
  - kind: http-endpoint
    name: "GET /offences/code/multiple"
    note: offenceCodes query parameter list
  - kind: http-endpoint
    name: "GET /offences/search"
  - kind: http-endpoint
    name: "GET /offences/id/{offenceId}"
  - kind: http-endpoint
    name: "GET /offences/severity-ratings"
  - kind: http-endpoint
    name: "GET /offences/ho-code/{offenceCode}"
  - kind: http-endpoint
    name: "GET /offences/load-results"
  - kind: http-endpoint
    name: "GET /offences/actuarial-mapping"
  - kind: http-endpoint
    name: "GET /schedule/all"
  - kind: http-endpoint
    name: "GET /schedule/by-id/{scheduleId}"
  - kind: http-endpoint
    name: "GET /schedule/offence-mapping/id/{offenceId}"
  - kind: http-endpoint
    name: "GET /schedule/pcsc-indicators"
  - kind: http-endpoint
    name: "GET /schedule/pcsc-lists"
  - kind: http-endpoint
    name: "GET /schedule/sds-early-release-exclusions"
  - kind: http-endpoint
    name: "GET /schedule/sds-offence-details"
  - kind: http-endpoint
    name: "GET /schedule/sds-early-release-exclusion-lists"
  - kind: http-endpoint
    name: "GET /schedule/progression-model-exclusion-lists"
  - kind: http-endpoint
    name: "GET /schedule/torera-offence-codes"
  - kind: http-endpoint
    name: "GET /schedule/torera-offence-codes-by-schedule-part"
  - kind: http-endpoint
    name: "POST /schedule/create"
    note: Needs ROLE_UPDATE_OFFENCE_SCHEDULES
  - kind: http-endpoint
    name: "PUT /schedule/{scheduleId}"
    note: Needs ROLE_UPDATE_OFFENCE_SCHEDULES
  - kind: http-endpoint
    name: "POST /schedule/{scheduleId}/part"
  - kind: http-endpoint
    name: "DELETE /schedule/part/{schedulePartId}"
  - kind: http-endpoint
    name: "POST /schedule/link-offence"
  - kind: http-endpoint
    name: "POST /schedule/unlink-offences"
  - kind: http-endpoint
    name: "GET /change-history/nomis"
  - kind: http-endpoint
    name: "GET /admin/feature-toggles"
  - kind: http-endpoint
    name: "PUT /admin/toggle-feature"
    note: Needs ROLE_MANAGE_OFFENCES_ADMIN
  - kind: http-endpoint
    name: "PUT /admin/schedule/{scheduleId}/status"
    note: Needs ROLE_MANAGE_OFFENCES_ADMIN
  - kind: http-endpoint
    name: "POST /admin/nomis/offences/reactivate"
    note: Needs ROLE_NOMIS_OFFENCE_ACTIVATOR
  - kind: http-endpoint
    name: "POST /admin/nomis/offences/deactivate"
    note: Needs ROLE_NOMIS_OFFENCE_ACTIVATOR
  - kind: http-endpoint
    name: "POST /admin/nomis/offences/encouragement/{parentOffenceId}"
    note: Needs ROLE_NOMIS_OFFENCE_ACTIVATOR
  - kind: topic
    name: "manage-offences.offence.changed"
    note: Domain event published to the hmppseventtopic SNS topic
  - kind: datastore
    name: "manage_offences"
    note: PostgreSQL database (name from CI config; deployed name comes from rds-instance-output secret)
consumes:
  - kind: service
    name: "prison-api"
    note: /api/offences/* endpoints that write offences, HO codes, statutes and schedule links to NOMIS
  - kind: http-endpoint
    name: "POST /api/offences/offence"
  - kind: http-endpoint
    name: "PUT /api/offences/offence"
  - kind: http-endpoint
    name: "POST /api/offences/ho-code"
  - kind: http-endpoint
    name: "POST /api/offences/statute"
  - kind: http-endpoint
    name: "POST /api/offences/link-to-schedule"
  - kind: http-endpoint
    name: "POST /api/offences/unlink-from-schedule"
  - kind: http-endpoint
    name: "PUT /api/offences/update-active-flag"
  - kind: http-endpoint
    name: "GET /api/offences/code/{offenceCode}"
  - kind: service
    name: "SDRS"
    note: HMCTS Standing Data Reference Service, host sdrs.apps.hmcts.net (staging host in dev)
  - kind: http-endpoint
    name: "POST /cld_StandingDataReferenceService/service/sdrs/sdrs/sdrsApi"
  - kind: service
    name: "hmpps-auth"
    note: JWKS and OAuth token endpoint under HMPPS_AUTH_URL
  - kind: topic
    name: "hmppseventtopic"
    note: HMPPS SQS topic id, ARN from HMPPS_SQS_TOPICS_HMPPSEVENTTOPIC_ARN
  - kind: datastore
    name: "mojap-manage-offences"
    note: S3 bucket written by Analytical Platform, read as parquet for Home Office codes
  - kind: datastore
    name: "shedlock"
    note: Lock table in the service's own PostgreSQL database
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
  - kind: package
    name: "net.javacrumbs.shedlock:shedlock-spring"
  - kind: package
    name: "io.awspring.cloud:spring-cloud-aws-starter-s3"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
---

# Interfaces

Everything that crosses the repository boundary. Authentication for inbound calls is a JWT from HMPPS Auth validated against `${hmpps.auth.url}/.well-known/jwks.json` (`application.yml`, `config/ResourceServerConfiguration.kt`).

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /offences/code/{offenceCode}` | Prefix match on offence code | `resource/OffenceController.kt:29` |
| http-endpoint | `GET /offences/code/unique/{offenceCode}` | Exactly one offence | `resource/OffenceController.kt:73` |
| http-endpoint | `GET /offences/code/multiple?offenceCodes=` | Batch lookup | `resource/OffenceController.kt:88` |
| http-endpoint | `GET /offences/search?searchString=&excludeLegislation=` | Text search | `resource/OffenceController.kt:44` |
| http-endpoint | `GET /offences/id/{offenceId}` | By numeric id | `resource/OffenceController.kt:58` |
| http-endpoint | `GET /offences/severity-ratings?offenceCodes=` | Unknown codes omitted | `resource/OffenceController.kt:101` |
| http-endpoint | `GET /offences/ho-code/{offenceCode}` | Cached; 404 if offence unknown, body may be empty | `resource/OffenceController.kt:114` |
| http-endpoint | `GET /offences/load-results` | Latest SDRS load result per cache | `resource/OffenceController.kt:139` |
| http-endpoint | `GET /offences/actuarial-mapping` | Offence code to risk actuarial weighting | `resource/OffenceController.kt:150` |
| http-endpoint | `GET /schedule/all`, `/schedule/by-id/{scheduleId}`, `/schedule/offence-mapping/id/{offenceId}` | Schedule reads | `resource/ScheduleController.kt:122-157` |
| http-endpoint | `GET /schedule/pcsc-indicators`, `/pcsc-lists`, `/sds-early-release-exclusions`, `/sds-offence-details`, `/sds-early-release-exclusion-lists`, `/progression-model-exclusion-lists`, `/torera-offence-codes`, `/torera-offence-codes-by-schedule-part` | Early-release / PCSC / TORERA classification. List endpoints are `@Cacheable` | `resource/ScheduleController.kt:159-248` |
| http-endpoint | `POST /schedule/create`, `PUT /schedule/{scheduleId}`, `POST /schedule/{scheduleId}/part`, `DELETE /schedule/part/{schedulePartId}`, `POST /schedule/link-offence`, `POST /schedule/unlink-offences` | Schedule maintenance; `ROLE_UPDATE_OFFENCE_SCHEDULES` | `resource/ScheduleController.kt:48-120` |
| http-endpoint | `GET /change-history/nomis?from=&to=` | Changes pushed to NOMIS | `resource/ChangeHistoryController.kt:22` |
| http-endpoint | `GET /admin/feature-toggles` | Any authenticated caller | `resource/AdminController.kt:49` |
| http-endpoint | `PUT /admin/toggle-feature`, `PUT /admin/schedule/{scheduleId}/status` | `ROLE_MANAGE_OFFENCES_ADMIN` | `resource/AdminController.kt:25-47` |
| http-endpoint | `POST /admin/nomis/offences/reactivate`, `/deactivate`, `/encouragement/{parentOffenceId}` | `ROLE_NOMIS_OFFENCE_ACTIVATOR` | `resource/AdminController.kt:58-89` |
| http-endpoint | `GET /health`, `GET /info`, `/swagger-ui.html`, `/v3/api-docs` | Actuator and OpenAPI; docs enabled via Helm env | `config/ResourceServerConfiguration.kt:32-39` |
| topic | `manage-offences.offence.changed` | SNS message, `eventType` message attribute, body has `additionalInformation.offenceCode`, version 1 | `service/EventService.kt:94` |
| scheduled job | SDRS sync (hourly full, 10-minute delta, nightly 03:05) | Feature-toggled, ShedLock | `service/SDRSService.kt:68-106` |
| scheduled job | NOMIS sync (hourly full, delta at minutes 5-55/10) | `service/OffenceService.kt:86-102` |
| scheduled job | HO code load (05:00 and 17:00) | `service/HoCodeService.kt:37` |
| scheduled job | Event publisher (minutes 5-55/10) | `service/EventService.kt:27` |
| datastore | PostgreSQL schema owned by this service | Flyway migrations; a DPR user is created by `V69__create_dpr_user.sql` for Digital Prison Reporting | `src/main/resources/migration/` |

Notes: `GET /schedule/**` is `permitAll` in the security chain, so schedule reads need no token. Callers without `ROLE_MANAGE_OFFENCES_ADMIN` do not see DRAFT schedules (`service/ScheduleVisibilityService.kt`).

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `prison-api` | Base URL `API_BASE_URL_PRISON_API`; client-credentials registration `prison-api` (scope read,write) | `config/WebClientConfiguration.kt:35`, `helm_deploy/values-*.yaml` |
| http-endpoint | `/api/offences/offence` (POST, PUT), `/ho-code`, `/statute`, `/link-to-schedule`, `/unlink-from-schedule`, `/update-active-flag` (PUT), `GET /api/offences/code/{code}` | NOMIS offence reference writes and reads | `service/PrisonApiClient.kt`, `service/PrisonApiUserClient.kt` |
| service | `SDRS` | Base URL `API_BASE_URL_SDRS` (`sdrs.staging.apps.hmcts.net` in dev, `sdrs.apps.hmcts.net` in preprod/prod) | `helm_deploy/values-dev.yaml:13` |
| http-endpoint | `POST /cld_StandingDataReferenceService/service/sdrs/sdrs/sdrsApi` | Single endpoint for GetOffence, GetApplications, GetControlTable, GetMojOffence messages | `service/SDRSApiClient.kt:15` |
| service | `hmpps-auth` | `HMPPS_AUTH_URL` (`/.well-known/jwks.json`, `/oauth/token`) | `application.yml:23-34` |
| topic | `hmppseventtopic` | Published via `HmppsQueueService`; ARN from secret `hmpps-domain-events-topic` | `service/EventService.kt:55`, `helm_deploy/hmpps-manage-offences-api/values.yaml:44` |
| datastore | `mojap-manage-offences` (S3) | Parquet read with S3 Select; Home Office codes and offence mappings under `extraction_timestamp=` folders | `service/AwsS3Service.kt:114`, `service/HoCodeService.kt:135` |
| datastore | PostgreSQL | `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASS` from secret `rds-instance-output`; `sslmode=verify-full` | `application.yml:48-51` |
| datastore | `shedlock` table | Distributed locks | `migration/common/V8__shedlock.sql` |
| other | Secrets/config names | `SYSTEM_CLIENT_ID`, `SYSTEM_CLIENT_SECRET`, `APPINSIGHTS_INSTRUMENTATIONKEY`, `DPR_USER`, `DPR_PASSWORD`, `HMPPS_SQS_TOPICS_HMPPSEVENTTOPIC_ARN` | `helm_deploy/hmpps-manage-offences-api/values.yaml:34-48` |
| package | `hmpps-kotlin-spring-boot-starter`, `hmpps-sqs-spring-boot-starter`, `shedlock-spring`, `spring-cloud-aws-starter-s3`, `springdoc-openapi-starter-webmvc-ui` | Main runtime libraries (also Spring Boot starters, Flyway, jjwt) | `build.gradle.kts:17-53` |

The README says the SDRS staging API is used only in dev; preprod and prod use the production SDRS host.
