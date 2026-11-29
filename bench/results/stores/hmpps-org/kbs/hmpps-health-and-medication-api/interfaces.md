---
title: Interfaces
summary: Endpoints, domain events, datastore and downstream services the Health and Medication API provides and consumes, with required roles and queue/topic names.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/healthandmedication/resource
  - src/main/kotlin/uk/gov/justice/digital/hmpps/healthandmedication/service/event
  - src/main/kotlin/uk/gov/justice/digital/hmpps/healthandmedication/client
  - src/main/kotlin/uk/gov/justice/digital/hmpps/healthandmedication/config/WebClientConfiguration.kt
  - src/main/resources/application.yml
  - src/main/resources/application-dev.yml
  - helm_deploy/hmpps-health-and-medication-api/values.yaml
  - build.gradle.kts
provides:
  - kind: http-endpoint
    name: "GET /prisoners/{prisonerNumber}"
    note: Health and medication data; role ..HEALTH_AND_MEDICATION_DATA__RO or RW
  - kind: http-endpoint
    name: "PUT /prisoners/{prisonerNumber}/diet-and-allergy"
    note: Replaces diet, allergy and catering data; needs ..DATA__RW
  - kind: http-endpoint
    name: "PUT /prisoners/{prisonerNumber}/smoker"
    note: Proxies smoker status to Prison API; needs ..DATA__RW
  - kind: http-endpoint
    name: "PUT /prisoners/{prisonerNumber}/merge-completion"
    note: Completes a pending merge; needs ..DATA__RW
  - kind: http-endpoint
    name: "POST /prisons/{prisonId}"
    note: Paged, filtered, sorted health data for a prison
  - kind: http-endpoint
    name: "GET /prisons/{prisonId}/filters"
    note: Available filters with counts
  - kind: http-endpoint
    name: "GET /reference-data/domains"
    note: Needs ROLE_HEALTH_AND_MEDICATION_API__REFERENCE_DATA__RO
  - kind: http-endpoint
    name: "GET /reference-data/domains/{domain}"
  - kind: http-endpoint
    name: "GET /reference-data/domains/{domain}/codes"
  - kind: http-endpoint
    name: "GET /reference-data/domains/{domain}/codes/{code}"
  - kind: http-endpoint
    name: "GET /subject-access-request"
    note: Provided by hmpps-kotlin SAR library; needs ROLE_SAR_DATA_ACCESS
  - kind: topic
    name: "prison-offender-events.prisoner.dietary.information.updated"
    note: Published to SNS topic hmppseventtopic when diet data changes
  - kind: datastore
    name: "health-and-medication-data"
    note: PostgreSQL database owned by this service; DPR has a read-only user
consumes:
  - kind: service
    name: "hmpps-auth"
    note: JWKS validation and OAuth2 client_credentials token (api.hmpps-auth.base-url)
  - kind: service
    name: "prisoner-search"
    note: GET /prisoner/{prisonerNumber}, GET /prison/{prisonId}/prisoners
  - kind: service
    name: "prison-api"
    note: PUT/GET /api/offenders/{offenderNo}[/smoker]
  - kind: http-endpoint
    name: "PUT /api/offenders/{offenderNo}/smoker"
  - kind: http-endpoint
    name: "GET /api/offenders/{offenderNo}"
  - kind: http-endpoint
    name: "GET /prisoner/{prisonerNumber}"
  - kind: http-endpoint
    name: "GET /prison/{prisonId}/prisoners"
  - kind: topic
    name: "prisoner-offender-search.prisoner.received"
  - kind: topic
    name: "prisoner-offender-search.prisoner.released"
  - kind: topic
    name: "prison-offender-events.prisoner.cell.move"
  - kind: topic
    name: "prison-offender-events.prisoner.merged"
  - kind: topic
    name: "hmppsdomaineventsqueue"
    note: SQS queue (with DLQ) subscribed to the shared domain events topic
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
---
# Interfaces

Role names below are abbreviated: `..DATA__RO` is `ROLE_HEALTH_AND_MEDICATION_API__HEALTH_AND_MEDICATION_DATA__RO` (likewise `RW`).

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /prisoners/{prisonerNumber}` | RO or RW. 404 if no non-deleted record. Includes pending merges. | `resource/HealthAndMedicationResource.kt:31` |
| http-endpoint | `PUT /prisoners/{prisonerNumber}/diet-and-allergy` | RW. Body `UpdateDietAndAllergyRequest`; replaces all lists; returns `DietAndAllergyResponse`; publishes event if something changed. | `HealthAndMedicationResource.kt:80` |
| http-endpoint | `PUT /prisoners/{prisonerNumber}/smoker` | RW. 204. `smokerStatus` one of `SMOKER_YES`, `SMOKER_VAPER`, `SMOKER_NO`. | `HealthAndMedicationResource.kt:132`, `PrisonerHealthService.kt:257` |
| http-endpoint | `PUT /prisoners/{prisonerNumber}/merge-completion` | RW. 204; 404 if no record. | `HealthAndMedicationResource.kt:183` |
| http-endpoint | `POST /prisons/{prisonId}` | RO or RW. Body has filters, `sort` (`prisonerName` or `location` plus direction), page, size, `surfaceRecordsPendingMerge`. 404 if Prisoner Search returns nothing. | `resource/PrisonsResource.kt:30` |
| http-endpoint | `GET /prisons/{prisonId}/filters` | RO or RW. Optional query filters `foodAllergies`, `medicalDietaryRequirements`, `personalisedDietaryRequirements`, `topLocationLevel`, `recentArrival` switch it to filtered counts. | `PrisonsResource.kt:63` |
| http-endpoint | `GET /reference-data/domains`, `/{domain}` | Needs `ROLE_HEALTH_AND_MEDICATION_API__REFERENCE_DATA__RO`. | `resource/ReferenceDataDomainResource.kt` |
| http-endpoint | `GET /reference-data/domains/{domain}/codes`, `/{code}` | Same role. | `resource/ReferenceDataCodeResource.kt` |
| http-endpoint | `GET /subject-access-request` | Query `prn`, `fromDate`, `toDate` (dd/mm/yyyy). Implemented by `SubjectAccessRequestService` via the HMPPS SAR library; the exact route and `ROLE_SAR_DATA_ACCESS` come from that library and the SAR docs comments. | `service/SubjectAccessRequestService.kt:48`, `readme/sar.md` |
| http-endpoint | `GET /health`, `/health/ping`, `/info` | Actuator at base path `/`; probes enabled. | `application.yml` (`management`) |
| http-endpoint | Swagger UI / `v3/api-docs` | Enabled only in dev (`springdoc` flags). | `application-dev.yml`, `values-development.yaml` |
| topic | `prison-offender-events.prisoner.dietary.information.updated` | Published through SNS topic id `hmppseventtopic` (ARN from secret `hmpps-domain-events-topic`). Payload `HmppsDomainEvent` with `detailUrl` = `{events.base-url}/prisoners/{prisonerNumber}`, `additionalInformation.nomsNumber`, `personReference` NOMS identifier. Only when `events.publish=true`. | `service/event/DomainEventsPublisher.kt:19`, `DomainEventService.kt` |
| datastore | `health-and-medication-data` | PostgreSQL; tables in [Data model](data-model.md). A read-only DPR user is created by migrations V12/V13 using `DPR_USER`/`DPR_PASSWORD` placeholders. | `application-dev.yml`, `application.yml` (flyway) |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` | `api.hmpps-auth.base-url`; JWT keys at `/.well-known/jwks.json`, tokens at `/oauth/token` (client `hmpps-health-and-medication-api`, `client_credentials`, scope `read`). | `application.yml` |
| service | `prisoner-search` | `api.prisoner-search.base-url`. `GET /prisoner/{prisonerNumber}`; `GET /prison/{prisonId}/prisoners?size=9999[&sort=]`. | `client/prisonersearch/PrisonerSearchClient.kt` |
| service | `prison-api` | `api.prison-api.base-url`. `PUT /api/offenders/{offenderNo}/smoker`; `GET /api/offenders/{offenderNo}`. User-token variant for smoker updates, system token for location lookups. | `client/prisonapi/PrisonApiClient.kt`, `config/WebClientConfiguration.kt` |
| topic | `hmppsdomaineventsqueue` | SQS queue (DLQ via secret `sqs-domain-events-dlq-secret`) read with `@SqsListener`; local names `domain-events-queue` / `domain-events-dlq`. | `service/event/DomainEventsListener.kt:25`, `application-dev.yml` |
| topic | `prisoner-offender-search.prisoner.received` / `.released` | Update stored location from Prisoner Search. | `DomainEventsListener.kt:38` |
| topic | `prison-offender-events.prisoner.cell.move` | Update location using Prison API. | `DomainEventsListener.kt:41` |
| topic | `prison-offender-events.prisoner.merged` | Logs/flags incomplete merge when removed record had data. | `DomainEventsListener.kt:40` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` (3.1.0) | Auth, error handling, SAR support. | `build.gradle.kts` |
| package | `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` (7.6.0) | SQS/SNS wiring. | `build.gradle.kts` |
| package | `io.sentry:sentry-spring-boot-4`, `org.springdoc:springdoc-openapi-starter-webmvc-ui` | Error reporting and OpenAPI. | `build.gradle.kts` |

### Required configuration (names only)

Secrets via Kubernetes (`helm_deploy/.../values.yaml`): `CLIENT_ID`, `CLIENT_SECRET`, `SENTRY_DSN`, `HMPPS_SQS_TOPICS_HMPPSEVENTTOPIC_ARN`, `HMPPS_SQS_QUEUES_HMPPSDOMAINEVENTSQUEUE_QUEUE_NAME`, `HMPPS_SQS_QUEUES_HMPPSDOMAINEVENTSQUEUE_DLQ_NAME`, `APPLICATIONINSIGHTS_CONNECTION_STRING`, `DATABASE_ENDPOINT`, `DATABASE_NAME`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `DPR_USER`, `DPR_PASSWORD`.
Per-environment env vars: `API_HMPPS_AUTH_BASE_URL`, `API_PRISONER_SEARCH_BASE_URL`, `API_PRISON_API_BASE_URL`, `EVENTS_PUBLISH`, `EVENTS_BASE_URL`, `HMPPS_SQS_ENABLED`.

Which other teams consume the endpoints is not determined from this repository.
