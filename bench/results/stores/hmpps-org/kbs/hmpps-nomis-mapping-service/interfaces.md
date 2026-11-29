---
title: Interfaces
summary: What the NOMIS mapping service exposes (REST mapping and lookup endpoints, a Postgres mapping database, a cron job) and what it consumes (HMPPS Auth JWKS, PostgreSQL, App Insights, secrets).
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/api/PublicApiResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/alerts/AlertsMappingResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/timed/ClearVisitBalanceAdjustmentEntries.kt
  - src/main/resources/application.yml
  - build.gradle.kts
  - helm_deploy/hmpps-nomis-mapping-service/values.yaml
  - helm_deploy/values-dev.yaml
provides:
  - kind: service
    name: "hmpps-nomis-mapping-service"
    note: REST API; container image ghcr.io/ministryofjustice/hmpps-nomis-mapping-service
  - kind: http-endpoint
    name: "GET /api/locations/nomis/{nomisLocationId}"
    note: NOMIS to DPS location id; roles NOMIS_DPS_MAPPING__LOCATIONS__R or sync RW
  - kind: http-endpoint
    name: "POST /api/locations/nomis"
    note: Bulk NOMIS to DPS location lookup
  - kind: http-endpoint
    name: "GET /api/locations/dps/{dpsLocationId}"
    note: DPS to NOMIS location id
  - kind: http-endpoint
    name: "POST /api/locations/dps"
    note: Bulk DPS to NOMIS location lookup
  - kind: http-endpoint
    name: "GET /api/sentences/nomis/booking-id/{nomisBookingId}/sentence-sequence/{nomisSentenceSequence}"
    note: Role NOMIS_DPS_MAPPING__SENTENCE__R or sync RW
  - kind: http-endpoint
    name: "POST /api/sentences/nomis"
    note: Bulk sentence lookup
  - kind: http-endpoint
    name: "POST /mapping/alerts"
    note: Representative of the per-domain create endpoints; role NOMIS_MAPPING_API__SYNCHRONISATION__RW
  - kind: http-endpoint
    name: "GET /mapping/alerts/nomis-booking-id/{bookingId}/nomis-alert-sequence/{alertSequence}"
  - kind: http-endpoint
    name: "GET /mapping/alerts/dps-alert-id/{dpsAlertId}"
  - kind: http-endpoint
    name: "DELETE /mapping/alerts/dps-alert-id/{dpsAlertId}"
  - kind: http-endpoint
    name: "POST /mapping/visits"
  - kind: http-endpoint
    name: "GET /mapping/visits/nomisId/{nomisId}"
  - kind: http-endpoint
    name: "GET /mapping/visits/vsipId/{vsipId}"
  - kind: http-endpoint
    name: "GET /mapping/visits/migrated/latest"
  - kind: http-endpoint
    name: "GET /prison/{prisonId}/room/nomis-room-id/{nomisRoomDescription}"
  - kind: datastore
    name: "mapping (PostgreSQL database, *_mapping tables)"
    note: Owned by this service; schema managed by Flyway
consumes:
  - kind: service
    name: "hmpps-auth"
    note: JWKS at ${api.base.url.hmpps-auth}/.well-known/jwks.json to validate JWTs
  - kind: datastore
    name: "PostgreSQL (dps-rds-instance-output)"
    note: RDS instance via DATABASE_ENDPOINT / DATABASE_NAME
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-webflux"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-data-r2dbc"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-flyway"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webflux-ui"
  - kind: package
    name: "net.javacrumbs.shedlock:shedlock-spring"
  - kind: package
    name: "org.postgresql:r2dbc-postgresql"
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-nomis-mapping-service` | Spring Boot REST API on port 8080; image `ghcr.io/ministryofjustice/hmpps-nomis-mapping-service`; dev host `nomis-sync-prisoner-mapping-dev.hmpps.service.justice.gov.uk` | `helm_deploy/hmpps-nomis-mapping-service/values.yaml`, `helm_deploy/values-dev.yaml` |
| http-endpoint | `GET /api/locations/nomis/{nomisLocationId}` | NOMIS internal location id to DPS location UUID. Roles `NOMIS_DPS_MAPPING__LOCATIONS__R` or `NOMIS_MAPPING_API__SYNCHRONISATION__RW` | `api/PublicApiResource.kt:29` |
| http-endpoint | `POST /api/locations/nomis` | Body: list of Long; returns `NomisDpsLocationMapping` list | `api/PublicApiResource.kt:67` |
| http-endpoint | `GET /api/locations/dps/{dpsLocationId}` | DPS location id to NOMIS id | `api/PublicApiResource.kt:114` |
| http-endpoint | `POST /api/locations/dps` | Body: list of String | `api/PublicApiResource.kt:152` |
| http-endpoint | `GET /api/sentences/nomis/booking-id/{nomisBookingId}/sentence-sequence/{nomisSentenceSequence}` | Roles `NOMIS_DPS_MAPPING__SENTENCE__R` or sync RW | `api/PublicApiResource.kt:199` |
| http-endpoint | `POST /api/sentences/nomis` | Body: list of `{nomisBookingId, nomisSentenceSequence}` | `api/PublicApiResource.kt:251` |
| http-endpoint | `POST /mapping/alerts` | Create alert mapping; 201 / 409 (error code 1409) | `alerts/AlertsMappingResource.kt:126` |
| http-endpoint | `GET /mapping/alerts/nomis-booking-id/{bookingId}/nomis-alert-sequence/{alertSequence}` | Lookup by NOMIS key | `alerts/AlertsMappingResource.kt:35` |
| http-endpoint | `GET /mapping/alerts/dps-alert-id/{dpsAlertId}` | Lookup by DPS id | `alerts/AlertsMappingResource.kt:68` |
| http-endpoint | `DELETE /mapping/alerts/dps-alert-id/{dpsAlertId}` | 204 | `alerts/AlertsMappingResource.kt:98` |
| http-endpoint | `POST /mapping/visits`, `GET /mapping/visits/nomisId/{nomisId}`, `GET /mapping/visits/vsipId/{vsipId}`, `GET /mapping/visits/migrated/latest` | Visit mappings | `resource/VisitMappingResource.kt:40-146` |
| http-endpoint | `GET /prison/{prisonId}/room/nomis-room-id/{nomisRoomDescription}` | Room mappings (also `GET`/`POST /prison/{prisonId}/room-mappings`) | `resource/VisitMappingResource.kt:172` |
| http-endpoint | `/mapping/<domain>/...` | ~55 further controllers, one per domain; see [mapping-resources](components/mapping-resources.md). Role `NOMIS_MAPPING_API__SYNCHRONISATION__RW` | `src/main/kotlin/.../**/*Resource.kt` |
| http-endpoint | `GET /health`, `GET /info` | Actuator at base path `/`; probes enabled (`/health/ping` used by docker-compose) | `src/main/resources/application.yml`, `docker-compose.yml` |
| datastore | `mapping` PostgreSQL database | `*_mapping` tables and migration tables; owned and migrated by this service | `src/main/resources/db/migration/` |
| other | Scheduled job "Clear expired visit adjustment mappings" | Cron `visit-balance-adjustment.expiry.schedule.cron` (`0 0 2 * * *`), deletes `visit_balance_adjustment_mapping` rows older than 28 days | `timed/ClearVisitBalanceAdjustmentEntries.kt:21` |
| http-endpoint | `/swagger-ui.html`, `/v3/api-docs` | Only enabled in dev (`springdoc.*.enabled`) | `application-dev.yml`, `helm_deploy/values-dev.yaml` |

No events, topics or queues are published or consumed: the code has no messaging dependency.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` | JWKS endpoint `${api.base.url.hmpps-auth}/.well-known/jwks.json` (env `API_BASE_URL_HMPPS_AUTH`; dev: `https://sign-in-dev.hmpps.service.justice.gov.uk/auth`) | `src/main/resources/application.yml`, `helm_deploy/values-dev.yaml` |
| datastore | PostgreSQL via secret `dps-rds-instance-output` | Env `DATABASE_ENDPOINT`, `DATABASE_NAME`, `SPRING_R2DBC_USERNAME/PASSWORD`, `SPRING_FLYWAY_USER/PASSWORD` (names only); SSL root cert `/home/appuser/.postgresql/root.crt` | `helm_deploy/hmpps-nomis-mapping-service/values.yaml` |
| service | Azure Application Insights | Secret `hmpps-nomis-mapping-service-application-insights` key `APPLICATIONINSIGHTS_CONNECTION_STRING`; `applicationinsights.json` | `helm_deploy/hmpps-nomis-mapping-service/values.yaml` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | HMPPS common starter (auth resource server, `ErrorResponse`) | `build.gradle.kts` |
| package | `org.springframework.boot:spring-boot-starter-webflux` | Reactive web | `build.gradle.kts` |
| package | `org.springframework.boot:spring-boot-starter-data-r2dbc` | Reactive data access | `build.gradle.kts` |
| package | `org.springframework.boot:spring-boot-starter-flyway` | Schema migrations | `build.gradle.kts` |
| package | `org.springdoc:springdoc-openapi-starter-webflux-ui` | OpenAPI/Swagger | `build.gradle.kts` |
| package | `net.javacrumbs.shedlock:shedlock-spring` | Distributed lock for the scheduled job | `build.gradle.kts` |
| package | `org.postgresql:r2dbc-postgresql` | Runtime driver (JDBC `org.postgresql:postgresql` for Flyway) | `build.gradle.kts` |

Inbound authorisation roles (not counterparts, listed for callers): `ROLE_NOMIS_MAPPING_API__SYNCHRONISATION__RW`, `ROLE_NOMIS_DPS_MAPPING__LOCATIONS__R`, `ROLE_NOMIS_DPS_MAPPING__SENTENCE__R`.
