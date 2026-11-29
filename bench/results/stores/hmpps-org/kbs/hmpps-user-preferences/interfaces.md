---
title: Interfaces
summary: HTTP endpoints, database, auth and telemetry dependencies that cross the hmpps-user-preferences service boundary.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsuserpreferences/controller/PreferencesController.kt
  - src/main/resources/application.yml
  - helm_deploy/hmpps-user-preferences/values.yaml
  - build.gradle.kts
provides:
  - kind: http-endpoint
    name: "GET /users/{userId}/preferences/{preferenceName}"
    note: Returns {items:[...]} for the user and preference name
  - kind: http-endpoint
    name: "PUT /users/{userId}/preferences/{preferenceName}"
    note: Replaces the list of items; returns 201
  - kind: http-endpoint
    name: "DELETE /users/{userId}/preferences/courts"
    note: Deletes all courts for a user (test usage only)
  - kind: service
    name: "hmpps-user-preferences"
    note: Pact provider name and deployed service
  - kind: datastore
    name: "hmppsuserpreferences"
    note: PostgreSQL schema containing table preference
consumes:
  - kind: service
    name: "hmpps-auth"
    note: JWT issuer/JWKS and /oauth/token via hmpps-auth.url
  - kind: datastore
    name: "hmppsuserpreferences"
    note: PostgreSQL schema, RDS instance
  - kind: service
    name: "Azure Application Insights"
    note: Custom event UserPreferencesUpdated
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
---
# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /users/{userId}/preferences/{preferenceName}` | Returns `{"items": ["..."]}`; empty list if none. Requires valid JWT. | `PreferencesController.kt:32` |
| http-endpoint | `PUT /users/{userId}/preferences/{preferenceName}` | Body `{"items": [...]}`; replaces all values; responds 201 with the body. | `PreferencesController.kt:36` |
| http-endpoint | `DELETE /users/{userId}/preferences/courts` | Removes `courts` preferences; 200. | `PreferencesController.kt:45` |
| http-endpoint | `GET /health`, `/info`, `/ping` | Unauthenticated actuator-style endpoints (actuator base path `/`). | `ResourceServerConfiguration.kt`, `application.yml` |
| service | `hmpps-user-preferences` | Pact provider name verified against a Pact broker; consumer test class is `PrepareACaseConsumerVerificationPactTest` (state "a user has selected relevant courts"). | `src/test/.../pact/PrepareACaseConsumerVerificationPactTest.kt` |
| datastore | `hmppsuserpreferences` | Postgres schema owned by this service; table `preference`. | `application.yml`, `V1_0__create_preferences_table.sql` |

Swagger/OpenAPI docs are disabled in `application.yml` (`springdoc.api-docs.enabled: false`), though README links a Swagger UI.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` | `hmpps-auth.url` (dev: `https://sign-in-dev.hmpps.service.justice.gov.uk/auth`, prod: `https://sign-in.hmpps.service.justice.gov.uk/auth`); `/issuer`, `/.well-known/jwks.json`, `/oauth/token`; health-pinged by `hmppsAuth`. | `application.yml`, `application-dev.yml`, `values-prod.yaml`, `HealthPingCheck.kt` |
| datastore | `hmppsuserpreferences` | PostgreSQL via JDBC; env `DATABASE_ENDPOINT`, `DATABASE_NAME`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` from k8s secret `hmpps-user-preferences-rds-instance-output`. | `application.yml`, `values.yaml` |
| service | Azure Application Insights | Env `APPLICATIONINSIGHTS_CONNECTION_STRING` from secret `hmpps-user-preferences-application-insights`; config `applicationinsights.json`. | `values.yaml`, `TelemetryService.kt` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | HMPPS shared starter (health, config). | `build.gradle.kts` |
| package | Spring Boot starters (`spring-boot-starter-data-jpa`, `-oauth2-resource-server`, `-webflux`, `-flyway`) | Runtime framework. | `build.gradle.kts` |
