---
title: Interfaces
summary: HTTP endpoints provided, and Microsoft Graph, HMPPS Auth, PostgreSQL and configuration consumed by hmpps-staff-lookup-service.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsstafflookupservice/controller/SearchController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsstafflookupservice/controller/IndexingController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsstafflookupservice/client/MicrosoftGraphClient.kt
  - src/main/resources/application.yml
  - helm_deploy/hmpps-staff-lookup-service/values.yaml
provides:
  - kind: http-endpoint
    name: "GET /staff/search"
    note: Search staff by partial e-mail; requires a valid HMPPS Auth JWT
  - kind: http-endpoint
    name: "POST /admin/refresh-staffs"
    note: Triggers re-index; hidden from OpenAPI and blocked at ingress
  - kind: datastore
    name: "staff"
    note: Postgres table of searchable staff, owned by this service
consumes:
  - kind: http-endpoint
    name: "GET /v1.0/users"
    note: Microsoft Graph users list, paged with $top and $skiptoken
  - kind: service
    name: "Microsoft Graph"
    note: Base URL from API_BASE_URL_MICROSOFT_GRAPH (https://graph.microsoft.com)
  - kind: service
    name: "login.microsoftonline.com"
    note: OAuth2 client-credentials token endpoint (OAUTH_ENDPOINT_URL)
  - kind: http-endpoint
    name: "GET /auth/.well-known/jwks.json"
    note: HMPPS Auth JWKS for validating inbound JWTs
  - kind: datastore
    name: "PostgreSQL"
    note: RDS instance via rds-postgresql-instance-output secret
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /staff/search?email=` | Required `email` param; matches `%email%` case-insensitively, max 20 rows ordered by email. Returns JSON array of `{firstName,lastName,email,jobTitle}`. Needs authenticated JWT (`@PreAuthorize("isAuthenticated()")`). | `controller/SearchController.kt:29`, `service/SearchStaffService.kt` |
| http-endpoint | `POST /admin/refresh-staffs?checkBuildRequired=true` | Starts async re-index and returns immediately. `permitAll` in the app; ingress denies `/admin/` with 401. Called by the CronJob in-cluster. | `controller/IndexingController.kt:27`, `helm_deploy/.../templates/refresh-cronjob.yaml` |
| http-endpoint | `GET /health`, `GET /info` | Actuator, base path `/`, probes enabled. | `application.yml` |
| http-endpoint | `/swagger-ui.html`, `/v3/api-docs` | springdoc OpenAPI UI. | `config/OpenApiConfiguration.kt` |
| datastore | `staff` (+ `staff_temp`, `build_status`) | Owned Postgres tables; not shared by design. | `db/migration/` |
| other | App Insights event `IndexBuildComplete` | Custom telemetry with `success`, `timeTaken`. | `service/telemetry/TelemetryEventType.kt` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | Microsoft Graph | `GET /v1.0/users/?$select=displayName,givenName,surname,jobTitle,mail,userPrincipalName&$top=<batch>`; batch default 100 (`microsoft.graph.batch-size`); 10 s response timeout, 3 retries. | `client/MicrosoftGraphClient.kt` |
| service | `login.microsoftonline.com` | Token URI `${oauth.endpoint.url}/${oauth.tenant.id}/oauth2/v2.0/token`, scope `https://graph.microsoft.com/.default`, registration `microsoft-graph-api`. | `application.yml`, `config/WebClientConfiguration.kt` |
| service | HMPPS Auth | JWKS at `${hmpps.auth.endpoint.url}/.well-known/jwks.json` (`sign-in-dev` / `sign-in` hosts). | `application.yml`, `helm_deploy/values-*.yaml` |
| datastore | PostgreSQL | R2DBC for runtime, JDBC for Flyway; `pg_trgm` extension required. | `application.yml`, `V1_0__ADD_STAFF_TABLES.sql` |
| service | `ghcr.io/ministryofjustice/hmpps-devops-tools` | Image used by the CronJob to curl the service. | `refresh-cronjob.yaml` |
| other | Application Insights | `APPLICATIONINSIGHTS_CONNECTION_STRING`. | `helm_deploy/.../values.yaml` |

### Required configuration (names only)

`DATABASE_USERNAME`, `DATABASE_PASSWORD`, `DATABASE_ENDPOINT`, `DATABASE_NAME` (secret `rds-postgresql-instance-output`); `OAUTH_CLIENT_ID`, `OAUTH_CLIENT_SECRET`, `OAUTH_TENANT_ID`, `APPINSIGHTS_INSTRUMENTATIONKEY` (secret `hmpps-staff-lookup-service`); `OAUTH_ENDPOINT_URL`, `API_BASE_URL_MICROSOFT_GRAPH`, `HMPPS_AUTH_ENDPOINT_URL`; `refresh_cronjob_schedule` (Helm value).
