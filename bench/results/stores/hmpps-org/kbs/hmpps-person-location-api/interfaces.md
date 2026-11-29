---
title: Interfaces
summary: Everything crossing the repo boundary - REST endpoints, SQS/SNS queues and event types, the NOMIS migration callback, Postgres, HMPPS Auth and required configuration.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/controller/EpisodeController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/controller/TimelineController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/sync/SyncController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/sync/ResyncController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/sync/ReconciliationController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/event/domain/DomainEventListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/event/domain/DomainEventPublisher.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/integration/nomis/MigrationClient.kt
  - src/main/resources/application.yml
  - helm_deploy/hmpps-person-location-api/values.yaml
  - build.gradle.kts
provides:
  - kind: http-endpoint
    name: "GET /integrations/people/{personIdentifier}/periods-of-custody"
    note: Periods of custody, most recent first; role ROLE_PERSON_LOCATION__PERIOD_OF_CUSTODY__RO
  - kind: http-endpoint
    name: "GET /integrations/people/{personIdentifier}/periods-of-custody/latest"
  - kind: http-endpoint
    name: "GET /integrations/people/{personIdentifier}/periods-of-custody/at"
    note: Query param anchorDateTime
  - kind: http-endpoint
    name: "GET /integrations/people/{personIdentifier}/timeline"
  - kind: http-endpoint
    name: "PUT /sync/custodial-series/{personIdentifier}"
    note: Role ROLE_PERSON_LOCATION__SYNC__RW
  - kind: http-endpoint
    name: "GET /sync/custodial-series/{id}"
  - kind: http-endpoint
    name: "DELETE /sync/custodial-series/{id}"
  - kind: http-endpoint
    name: "PUT /sync/external-movements/{personIdentifier}"
  - kind: http-endpoint
    name: "GET /sync/external-movements/{id}"
  - kind: http-endpoint
    name: "DELETE /sync/external-movements/{id}"
  - kind: http-endpoint
    name: "PUT /resync/external-movements/{personIdentifier}"
  - kind: http-endpoint
    name: "GET /reconciliation/external-movements/{personIdentifier}"
  - kind: datastore
    name: "person_location"
    note: Owned PostgreSQL database (tables custodial_series, external_movement, etc.)
  - kind: service
    name: "hmpps-person-location-api"
    note: Container image ghcr.io/ministryofjustice/hmpps-person-location-api
consumes:
  - kind: topic
    name: "hmppseventtopic"
    note: SNS topic id; hmppsdomaineventsqueue is subscribed to it
  - kind: topic
    name: "hmppsdomaineventsqueue"
    note: SQS queue, with DLQ; listens for prisoner merged and booking moved events
  - kind: topic
    name: "internalevents"
    note: Own SQS queue (with DLQ) used for refresh requests
  - kind: topic
    name: "prison-offender-events.prisoner.merged"
  - kind: topic
    name: "prison-offender-events.prisoner.booking.moved"
  - kind: http-endpoint
    name: "PUT /migrate/person-location/repair/{personIdentifier}"
    note: On prisoner-nomis-migration
  - kind: service
    name: "prisoner-nomis-migration"
    note: integration.nomis-migration.url
  - kind: service
    name: "hmpps-auth"
    note: integration.hmpps-auth.url; JWKS and /oauth/token
  - kind: datastore
    name: "person_location"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
  - kind: package
    name: "io.sentry:sentry-spring-boot-4"
---

# Interfaces

All HTTP endpoints require an OAuth2 JWT issued by HMPPS Auth and are guarded with `@PreAuthorize` on the controller class. Role names are defined in `src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/access/Roles.kt`. Health and info are exposed at `/health` and `/info` (`management.endpoints.web.base-path: /`).

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /integrations/people/{personIdentifier}/periods-of-custody` | All periods of custody, reverse chronological; `concludedAt` null if current. Role `ROLE_PERSON_LOCATION__PERIOD_OF_CUSTODY__RO` | `controller/EpisodeController.kt:49` |
| http-endpoint | `GET /integrations/people/{personIdentifier}/periods-of-custody/latest` | Most recent period; 404 if none | `controller/EpisodeController.kt:77` |
| http-endpoint | `GET /integrations/people/{personIdentifier}/periods-of-custody/at` | Period covering `anchorDateTime` (LocalDateTime); 404 if none | `controller/EpisodeController.kt:106` |
| http-endpoint | `GET /integrations/people/{personIdentifier}/timeline` | Chronological periods with nested prison stays; empty `periods` if none | `controller/TimelineController.kt:47` |
| http-endpoint | `PUT /sync/custodial-series/{personIdentifier}` | Upsert a custodial series (NOMIS booking); returns `ReferenceId`. Role `ROLE_PERSON_LOCATION__SYNC__RW` | `sync/SyncController.kt:30` |
| http-endpoint | `GET /sync/custodial-series/{id}` | Fetch series by DPS UUID | `sync/SyncController.kt:36` |
| http-endpoint | `DELETE /sync/custodial-series/{id}` | 204 on success | `sync/SyncController.kt:39` |
| http-endpoint | `PUT /sync/external-movements/{personIdentifier}` | Upsert a movement; 409 on person mismatch; queues interval refresh | `sync/SyncController.kt:45` |
| http-endpoint | `GET /sync/external-movements/{id}` | Fetch movement by UUID | `sync/SyncController.kt:51` |
| http-endpoint | `DELETE /sync/external-movements/{id}` | 204; queues interval refresh | `sync/SyncController.kt:54` |
| http-endpoint | `PUT /resync/external-movements/{personIdentifier}` | Bulk replace of a person's series and movements; returns DPS id mappings | `sync/ResyncController.kt:20` |
| http-endpoint | `GET /reconciliation/external-movements/{personIdentifier}` | Series, movements and expected legacy IN/OUT status | `sync/ReconciliationController.kt:18` |
| datastore | `person_location` | PostgreSQL schema managed by Flyway (`db/schema`); database name from local compose/test config | `src/main/resources/db/schema/`, `docker-compose.yml` |
| service | `hmpps-person-location-api` | Docker image `ghcr.io/ministryofjustice/hmpps-person-location-api`, port 8080; hosts `person-location-api-{dev,preprod,prod}.hmpps.service.justice.gov.uk` | `helm_deploy/hmpps-person-location-api/values.yaml`, `helm_deploy/values-dev.yaml` |
| other | Swagger UI / OpenAPI docs | Enabled only in dev (and test) profile | `src/main/resources/application-dev.yml` |
| topic | Outbound domain events via `hmppseventtopic` | Outbox rows in `hmpps_domain_event` are published as SNS batches with `eventType` attribute. **No concrete outbound event type is defined in this commit** (only inbound types exist in `event/domain/Prisoner.kt`); the relay is not invoked anywhere | `event/domain/DomainEventPublisher.kt` |

No scheduled jobs are defined in application code; the Helm chart enables a DLQ retry cronjob (`retryDlqCronjob`, `0/30 7-19 * * 1-5`) from the shared chart.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| topic | `hmppsdomaineventsqueue` | SQS listener (`@SqsListener`) handling `prison-offender-events.prisoner.merged` and `prison-offender-events.prisoner.booking.moved`; other types ignored. Queue subscribed to topic id `hmppseventtopic` in test config | `event/domain/DomainEventListener.kt:20`, `src/test/resources/application-test.yml` |
| topic | `hmppseventtopic` | SNS topic ARN from secret `hmpps-domain-events-topic` (`HMPPS_SQS_TOPICS_HMPPSEVENTTOPIC_ARN`); also the publish target | `helm_deploy/hmpps-person-location-api/values.yaml`, `event/domain/DomainEventPublisher.kt:31` |
| topic | `internalevents` | Own SQS queue and DLQ: publishes and consumes `person.external-movement-intervals.refresh` and `all.external-movement-intervals.refresh` | `event/internal/InternalEventEmitter.kt:27`, `event/internal/InternalEventListener.kt:20` |
| topic | `prisoner-offender-search.prisoner.updated`, `prison-offender-search.prisoner.received` | Event types modelled (`PrisonerUpdated`, `PrisonerReceived`) but the listener does nothing with them | `event/domain/Prisoner.kt` |
| http-endpoint | `PUT /migrate/person-location/repair/{personIdentifier}` | Asks NOMIS migration service to repair a person after merge/booking move; 10 s timeout, retries transient errors | `integration/nomis/MigrationClient.kt:22` |
| service | `prisoner-nomis-migration` | Base URL `integration.nomis-migration.url` (dev: `https://prisoner-nomis-migration-dev.hmpps.service.justice.gov.uk`) | `src/main/resources/application-dev.yml`, `config/WebClientConfiguration.kt` |
| service | `hmpps-auth` | `integration.hmpps-auth.url` (dev: `https://sign-in-dev.hmpps.service.justice.gov.uk/auth`); JWKS at `/.well-known/jwks.json`, client-credentials at `/oauth/token` | `src/main/resources/application.yml:63` |
| datastore | `person_location` | PostgreSQL via JDBC, SSL `verify-full`, Flyway migrations at start-up | `src/main/resources/application.yml:9` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | HMPPS common Kotlin patterns (security, errors) | `build.gradle.kts` |
| package | `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` | Queue/topic configuration and `HmppsQueueService` | `build.gradle.kts` |
| package | `org.springdoc:springdoc-openapi-starter-webmvc-ui` | OpenAPI/Swagger | `build.gradle.kts` |
| package | `io.sentry:sentry-spring-boot-4` | Error reporting | `build.gradle.kts` |

### Required configuration and secrets (names only)

From `helm_deploy/hmpps-person-location-api/values.yaml` (`namespace_secrets`): `APPLICATIONINSIGHTS_CONNECTION_STRING`, `SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `CLIENT_ID`, `CLIENT_SECRET` (OAuth client for calling `prisoner-nomis-migration`), `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASS`, `HMPPS_SQS_TOPICS_HMPPSEVENTTOPIC_ARN`, `HMPPS_SQS_QUEUES_HMPPSDOMAINEVENTSQUEUE_QUEUE_NAME`, `HMPPS_SQS_QUEUES_HMPPSDOMAINEVENTSQUEUE_DLQ_NAME`, `HMPPS_SQS_QUEUES_INTERNALEVENTS_QUEUE_NAME`, `HMPPS_SQS_QUEUES_INTERNALEVENTS_DLQ_NAME`. Per-environment profile values: `integration.hmpps-auth.url`, `integration.nomis-migration.url`, `service.api-base-url`.
