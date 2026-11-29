---
title: Interfaces
summary: Everything crossing the repository boundary - search API and indexer admin endpoints, published prisoner-offender-search domain events, consumed queues/events, upstream APIs, datastores and secrets.
order: 20
provides:
  - kind: service
    name: "hmpps-prisoner-search"
    note: Search API container image ghcr.io/ministryofjustice/hmpps-prisoner-search
  - kind: service
    name: "hmpps-prisoner-search-indexer"
    note: Indexer container image ghcr.io/ministryofjustice/hmpps-prisoner-search-indexer
  - kind: http-endpoint
    name: "POST /prisoner-search/match-prisoners"
  - kind: http-endpoint
    name: "POST /prisoner-search/possible-matches"
  - kind: http-endpoint
    name: "POST /prisoner-search/prisoner-numbers"
  - kind: http-endpoint
    name: "POST /prisoner-search/booking-ids"
  - kind: http-endpoint
    name: "POST /prisoner-search/release-date-by-prison"
  - kind: http-endpoint
    name: "GET /prisoner-search/prison/{prisonId}"
  - kind: http-endpoint
    name: "POST /prisoner-search/match"
    note: Deprecated
  - kind: http-endpoint
    name: "POST /global-search"
  - kind: http-endpoint
    name: "GET /prisoner/{id}"
  - kind: http-endpoint
    name: "GET /prison/{prisonId}/prisoners"
  - kind: http-endpoint
    name: "POST /attribute-search"
  - kind: http-endpoint
    name: "GET /attribute-search/attributes"
  - kind: http-endpoint
    name: "POST /match-prisoners"
  - kind: http-endpoint
    name: "POST /restricted-patient-search/match-restricted-patients"
  - kind: http-endpoint
    name: "POST /keyword"
  - kind: http-endpoint
    name: "POST /prisoner-detail"
  - kind: http-endpoint
    name: "POST /physical-detail"
  - kind: http-endpoint
    name: "GET /reference-data/{attribute}"
  - kind: http-endpoint
    name: "GET /reference-data/alerts/types"
  - kind: http-endpoint
    name: "GET /response-fields"
  - kind: http-endpoint
    name: "GET /prisoner-location/all"
  - kind: http-endpoint
    name: "GET /prisoner-location/scroll/{scroll-id}"
  - kind: http-endpoint
    name: "PUT /refresh-index"
    note: Indexer; role PRISONER_INDEX
  - kind: http-endpoint
    name: "PUT /refresh-index/active"
  - kind: http-endpoint
    name: "PUT /maintain-index/index-prisoner/{prisonerNumber}"
  - kind: http-endpoint
    name: "GET /compare-index/ids"
  - kind: http-endpoint
    name: "GET /compare-index/prisoner/{prisonerNumber}"
  - kind: http-endpoint
    name: "GET /prisoner-differences"
  - kind: http-endpoint
    name: "PUT /events/prisoner/received/{prisonerNumber}"
    note: Role EVENTS_ADMIN
  - kind: http-endpoint
    name: "PUT /events/prisoner/released/{prisonerNumber}"
  - kind: http-endpoint
    name: "PUT /events/prisoner/created/{prisonerNumber}"
  - kind: http-endpoint
    name: "PUT /events/prisoner/removed/{prisonerNumber}"
  - kind: topic
    name: "prisoner-offender-search.prisoner.created"
  - kind: topic
    name: "prisoner-offender-search.prisoner.updated"
  - kind: topic
    name: "prisoner-offender-search.prisoner.received"
  - kind: topic
    name: "prisoner-offender-search.prisoner.released"
  - kind: topic
    name: "prisoner-offender-search.prisoner.removed"
  - kind: topic
    name: "prisoner-offender-search.prisoner.alerts-updated"
  - kind: topic
    name: "prisoner-offender-search.prisoner.convicted-status-changed"
  - kind: datastore
    name: "prisoner-search"
    note: OpenSearch index holding one Prisoner document per prisoner number
  - kind: datastore
    name: "prisoner_differences"
    note: PostgreSQL table in the indexer database
consumes:
  - kind: topic
    name: "domainevents"
    note: SNS topic (async-api.yml); indexer publishes to it and its queues receive domain events
  - kind: topic
    name: "incentives.iep-review.inserted"
  - kind: topic
    name: "incentives.iep-review.updated"
  - kind: topic
    name: "incentives.iep-review.deleted"
  - kind: topic
    name: "incentives.prisoner.next-review-date-changed"
  - kind: topic
    name: "cell.sharing.risk.assessment.created"
  - kind: topic
    name: "cell.sharing.risk.assessment.amended"
  - kind: topic
    name: "restricted-patients.patient.added"
  - kind: topic
    name: "restricted-patients.patient.removed"
  - kind: topic
    name: "restricted-patients.patient.supporting-prison-changed"
  - kind: topic
    name: "person.alerts.changed"
  - kind: topic
    name: "complexity-of-need.level.changed"
  - kind: topic
    name: "syscon-devs-dev-hmpps_prisoner_search_offender_queue"
    note: NOMIS offender events queue (hmpps.sqs id offenderqueue); names are per environment
  - kind: topic
    name: "syscon-devs-dev-hmpps_prisoner_search_domain_queue"
    note: hmpps.sqs id hmppsdomainqueue
  - kind: topic
    name: "syscon-devs-dev-hmpps_prisoner_search_index_queue"
    note: Own index-build queue (id index)
  - kind: topic
    name: "syscon-devs-dev-hmpps_prisoner_search_publish_queue"
    note: Own outbound publish queue (id publish)
  - kind: service
    name: "hmpps-auth"
    note: JWKS and client-credentials token endpoint (sign-in-dev.hmpps.service.justice.gov.uk/auth in dev)
  - kind: service
    name: "prison-api"
  - kind: service
    name: "nomis-prisoner-api"
  - kind: service
    name: "incentives-api"
  - kind: service
    name: "alerts-api"
  - kind: service
    name: "restricted-patients-api"
  - kind: service
    name: "complexity-of-need"
  - kind: service
    name: "prison-register"
  - kind: service
    name: "cell-sharing-risk-assessment-api"
  - kind: datastore
    name: "prisoner-search"
    note: OpenSearch (OPENSEARCH_URIS)
  - kind: datastore
    name: "prisoner_differences"
    note: PostgreSQL (DB_SERVER, DB_NAME)
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
  - kind: package
    name: "org.opensearch.client:spring-data-opensearch-starter"
---

# Interfaces

Both applications listen on port 8080 and are secured as OAuth2 resource servers (JWT validated against HMPPS Auth's `/.well-known/jwks.json`). Swagger UI is enabled only in dev (`SPRINGDOC_*` env in `helm_deploy/values-dev.yaml`). Health/info are exposed at `/health` and `/info` (`management.endpoints.web.base-path: /`).

## Provides

### Search API (`hmpps-prisoner-search`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /prisoner-search/match-prisoners` | Match by identifiers/name; roles `ROLE_GLOBAL_SEARCH`, `ROLE_PRISONER_SEARCH`, `PRISONER_SEARCH__PRISONER__RO`; optional `responseFields` | `hmpps-prisoner-search/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/search/resource/PrisonerSearchResource.kt:52` |
| http-endpoint | `POST /prisoner-search/possible-matches`, `/prisoner-numbers`, `/booking-ids`, `/release-date-by-prison`; `GET /prisoner-search/prison/{prisonId}` | Same role set; list/lookup variants | `PrisonerSearchResource.kt:80-170` |
| http-endpoint | `POST /prisoner-search/match` | Deprecated alias of match-prisoners | `PrisonerSearchResource.kt:44` |
| http-endpoint | `POST /global-search` | Global search; also `ROLE_GLOBAL_SEARCH` | `GlobalSearchResource.kt:33` |
| http-endpoint | `GET /prisoner/{id}` | Single prisoner by NOMS number; also `ROLE_VIEW_PRISONER_DATA`. This is the `detailUrl` in published events | `GlobalSearchResource.kt:69` |
| http-endpoint | `GET /prison/{prisonId}/prisoners` | Prisoners in a prison; roles `ROLE_PRISONER_IN_PRISON_SEARCH`, `ROLE_PRISONER_SEARCH` | `PrisonersInPrisonResource.kt:113` |
| http-endpoint | `POST /attribute-search`, `GET /attribute-search/attributes` | Flexible attribute query tree | `AttributeSearchResource.kt:37,242` |
| http-endpoint | `POST /match-prisoners` | Older top-level match resource | `PrisonerMatchResource.kt:74` |
| http-endpoint | `POST /restricted-patient-search/match-restricted-patients` | Restricted patient search | `RestrictedPatientSearchResource.kt:33` |
| http-endpoint | `POST /keyword`, `POST /prisoner-detail`, `POST /physical-detail` | Tagged "Experimental" in OpenAPI | `PrisonerKeywordResource.kt`, `PrisonerDetailResource.kt`, `PhysicalDetailResource.kt` |
| http-endpoint | `GET /reference-data/{attribute}`, `GET /reference-data/alerts/types` | Distinct values / alert types | `ReferenceDataResource.kt:60,99` |
| http-endpoint | `GET /response-fields` | Lists valid `responseFields` | `ResponseFieldsResource.kt` |
| http-endpoint | `GET /prisoner-location/all`, `GET /prisoner-location/scroll/{scroll-id}` | Scroll over all prisoners (10,000/page); role `PRISONER_SEARCH__PRISONER_LOCATION__RO` | `AllPrisonerLocationResource.kt` |
| service | `hmpps-prisoner-search` | Image `ghcr.io/ministryofjustice/hmpps-prisoner-search`; dev host `prisoner-search-dev.prison.service.justice.gov.uk` | `hmpps-prisoner-search/helm_deploy/hmpps-prisoner-search/values.yaml`, `values-dev.yaml` |

### Indexer (`hmpps-prisoner-search-indexer`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `PUT /refresh-index`, `PUT /refresh-index/active` | Start full / active index refresh; role `PRISONER_INDEX` | `hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/resource/RefreshIndexResource.kt:22,39` |
| http-endpoint | `PUT /maintain-index/index-prisoner/{prisonerNumber}` | Re-index one prisoner | `MaintainIndexResource.kt:25` |
| http-endpoint | `GET /compare-index/ids`, `GET /compare-index/prisoner/{prisonerNumber}` | Compare index to NOMIS | `CompareIndexResource.kt:26,40` |
| http-endpoint | `GET /prisoner-differences` | Query stored diffs | `PrisonerDifferencesResource.kt:57` |
| http-endpoint | `PUT /events/prisoner/{received,released,created,removed}/{prisonerNumber}` | Manually raise a domain event after failure; role `ROLE_EVENTS_ADMIN`; returns 202 | `DomainEventsResource.kt:26,55,82,102` |
| topic | `prisoner-offender-search.prisoner.created / updated / received / released / removed / alerts-updated / convicted-status-changed` | Published to the HMPPS domain events SNS topic via the `publish` queue; schemas referenced from `hmpps-domain-events` repo; `updated` carries `categoriesChanged` | `HmppsDomainEventEmitter.kt:178-184`, `hmpps-prisoner-search-indexer/async-api.yml` |
| datastore | `prisoner-search` (OpenSearch index) | Owned by the indexer, read by the search API | `common/.../config/OpenSearchIndexConfiguration.kt:9` |
| datastore | `prisoner_differences` | Flyway-managed table | `hmpps-prisoner-search-indexer/src/main/resources/db/migration/V1_1__prisoner_differences.sql` |
| other | Batch types `COMPARE_INDEX_SIZE`, `FULL_INDEX_REFRESH`, `ACTIVE_INDEX_REFRESH` | Kubernetes cronjobs (`batchjobs` in helm values) start the app with `batch.enabled`; app exits afterwards | `batch/BatchManager.kt`, `helm_deploy/hmpps-prisoner-search-indexer/values.yaml` |
| service | `hmpps-prisoner-search-indexer` | Image `ghcr.io/ministryofjustice/hmpps-prisoner-search-indexer`; dev host `prisoner-search-indexer-dev.prison.service.justice.gov.uk` | `hmpps-prisoner-search-indexer/helm_deploy/` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| topic | NOMIS offender events (queue id `offenderqueue`) | Event types such as `OFFENDER_BOOKING-CHANGED`, `EXTERNAL_MOVEMENT_RECORD-INSERTED`, `OFFENDER-DELETED`, `BOOKING-DELETED`, `AGENCY_INTERNAL_LOCATIONS-UPDATED`; `ASSESSMENT-*` are republished with delay | `listeners/OffenderEventListener.kt:93` |
| topic | Domain events (queue id `hmppsdomainqueue`) | `incentives.iep-review.*`, `incentives.prisoner.next-review-date-changed`, `cell.sharing.risk.assessment.created/amended` (ignored unless `csra.from-csra-api`), `restricted-patients.patient.*`, `person.alerts.changed`, `complexity-of-need.level.changed` | `listeners/DomainEventListener.kt:44` |
| topic | Index queue (id `index`) | Self-sent refresh work items (`IndexRequestType`) | `listeners/PopulateIndexListener.kt:24` |
| topic | Publish queue (id `publish`) and SNS topic `HMPPS_SQS_TOPICS_HMPPSEVENTTOPIC_ARN` | Outbound events | `HmppsDomainEventEmitter.kt:45`, `helm_deploy/hmpps-prisoner-search-indexer/values.yaml` |
| service | `prison-api` | `GET /api/prisoner-search/offenders/{offenderNo}`, `/api/prisoners/prisoner-numbers`, `/api/bookings/{bookingId}`, `/api/bookings/{bookingId}/identifiers?type=MERGED` | `services/NomisService.kt` |
| service | `nomis-prisoner-api` | ID-range paging for refresh (`NomisPrisonerService`) | `config/WebClientConfiguration.kt:37` |
| service | `incentives-api`, `alerts-api`, `restricted-patients-api`, `complexity-of-need`, `cell-sharing-risk-assessment-api`, `prison-register` | `GET /prisoners/{offenderNo}/alerts`; `GET /restricted-patient/prison-number/{prisonerNumber}`; `GET /v1/complexity-of-need/offender-no/{offenderNo}`; `GET /prisons` | `AlertsService.kt`, `RestrictedPatientService.kt`, `ComplexityOfNeedService.kt`, `PrisonRegisterService.kt` |
| service | `alerts-api` (from search API) | `GET /alert-types?includeInactive=true` for reference data | `hmpps-prisoner-search/src/main/kotlin/.../services/AlertsApiService.kt:21` |
| service | `hmpps-auth` | JWKS + `/oauth/token` client credentials | both `application.yml` |
| datastore | OpenSearch `prisoner-search` | `OPENSEARCH_URIS` secret from `opensearch` namespace secret | `helm_deploy/.../values.yaml` |
| datastore | PostgreSQL (indexer) | `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASS` from `rds-instance-output` secret | `hmpps-prisoner-search-indexer/src/main/resources/application.yml` |
| package | `hmpps-kotlin-spring-boot-starter`, `hmpps-sqs-spring-boot-starter`, `spring-data-opensearch-starter` | Runtime libraries | module `build.gradle.kts` files |
| other | Configuration names | `*_CLIENT_ID` / `*_CLIENT_SECRET` for ALERTS, COMPLEXITY_OF_NEED, INCENTIVES, NOMIS_API, PRISON_API, RESTRICTED_PATIENTS, CSRA (dev), `ALERTS_API_CLIENT_*` (search); `APPLICATIONINSIGHTS_CONNECTION_STRING`; `API_BASE_URL_*`; `HMPPS_SQS_*` | helm `values*.yaml` |

The search API's package dependency on `common` is internal to the repo (`project(":common")`), not published.
