---
title: Interfaces
summary: HTTP endpoints Launchpad Auth exposes (OAuth2 authorize/token, JWKS, approved-clients API, admin purge jobs) and the services, database and secrets it consumes.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/resource/AuthController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/resource/TokenController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/resource/UserApprovedClientController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/resource/JwkController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/resource/AuthJobsEndpoints.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/service/integration/prisonerapi/model/PrisonApiClient.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/service/integration/prisonerapi/model/HmppsAuthClient.kt
  - src/main/resources/application.yml
  - src/main/resources/application-dev.yml
  - helm_deploy/hmpps-launchpad-auth/values.yaml
provides:
  - kind: http-endpoint
    name: "GET /v1/oauth2/authorize"
    note: Starts the authorization-code flow; redirects to Azure AD or consent page then to redirect_uri
  - kind: http-endpoint
    name: "POST /v1/oauth2/token"
    note: Exchanges authorization_code or refresh_token for id/access/refresh tokens; client Basic auth
  - kind: http-endpoint
    name: "GET /v1/users/{user-id}/clients"
    note: Lists clients a user approved; Bearer token with user.clients.read
  - kind: http-endpoint
    name: "DELETE /v1/users/{user-id}/clients/{client-id}"
    note: Revokes a client's access; Bearer token with user.clients.delete
  - kind: http-endpoint
    name: "GET /.well-known/jwks.json"
    note: Public JWK set (RS256) for verifying issued tokens
  - kind: http-endpoint
    name: "POST /v1/oauth2/callback"
    note: Azure AD form_post return (id_token, state); not for clients
  - kind: http-endpoint
    name: "POST /v1/oauth2/authorize-client"
    note: Consent page form submission; not for clients
  - kind: http-endpoint
    name: "POST /v1/admin/purge-stale-sso-tokens"
    note: Internal cron endpoint
  - kind: http-endpoint
    name: "POST /v1/admin/purge-inactive-users"
    note: Internal cron endpoint
  - kind: service
    name: "hmpps-launchpad-auth"
    note: Kubernetes service and container image ghcr.io/ministryofjustice/hmpps-launchpad-auth
  - kind: datastore
    name: "client"
    note: PostgreSQL table of registered OAuth clients
  - kind: datastore
    name: "sso_request"
    note: PostgreSQL table of in-flight login requests and authorization codes
  - kind: datastore
    name: "user_approved_client"
    note: PostgreSQL table of per-user client approvals
consumes:
  - kind: service
    name: "Azure AD (login.microsoftonline.com)"
    note: Browser redirect to oauth2/v2.0/authorize with response_mode=form_post
  - kind: service
    name: "HMPPS Auth"
    note: POST /oauth/token?grant_type=client_credentials; also health check
  - kind: service
    name: "Prison API"
    note: GET /api/bookings/offenderNo/{offenderId}; also health check
  - kind: service
    name: "Azure Application Insights"
    note: Telemetry via APPLICATIONINSIGHTS_CONNECTION_STRING
  - kind: datastore
    name: "PostgreSQL (rds-postgresql-instance-output)"
    note: Database launchpad; credentials from RDS secret
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "io.jsonwebtoken:jjwt-api"
  - kind: package
    name: "com.nimbusds:nimbus-jose-jwt"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /v1/oauth2/authorize` | Query: `client_id` (UUID), `response_type=code` (only supported), `scope` (space-delimited), `redirect_uri`, optional `state`/`nonce` (max 128 chars). Responds 302. Errors are redirected to `redirect_uri` (`SsoException`). `openid`, `email`, `profile` are stripped from scope (allow-list `launchpad.auth.allowlisted-scopes`). | `resource/AuthController.kt:57` |
| http-endpoint | `POST /v1/oauth2/token` | Form-encoded: `grant_type` (`authorization_code` or `refresh_token`), `code`, `redirect_uri`, `refresh_token`, `nonce`. Requires `Authorization: Basic base64(clientId:secret)`. Returns `Token` JSON (id_token, access_token, refresh_token, token_type `Bearer`, expires_in). | `resource/TokenController.kt:60` |
| http-endpoint | `GET /v1/users/{user-id}/clients` | Bearer access token with scope `user.clients.read`; token `sub` must equal `user-id`. `page` (default 1), `size` (default/max 20). Returns `PagedResult<UserApprovedClientDto>`. | `resource/UserApprovedClientController.kt:65` |
| http-endpoint | `DELETE /v1/users/{user-id}/clients/{client-id}` | Bearer token with `user.clients.delete`. 204 on success; auto-approve clients cannot be revoked (400). | `resource/UserApprovedClientController.kt:90` |
| http-endpoint | `GET /.well-known/jwks.json` | JWK set with one RSA key (`use=sig`, `alg=RS256`, `kid` from `KID`). | `resource/JwkController.kt:17` |
| http-endpoint | `POST /v1/oauth2/callback` | Hidden; Azure AD `form_post` with `id_token` and `state`. | `resource/AuthController.kt:106` |
| http-endpoint | `POST /v1/oauth2/authorize-client` | Hidden; consent form with `state`, `user_approval`. | `resource/AuthController.kt:113` |
| http-endpoint | `POST /v1/admin/purge-stale-sso-tokens` | Hidden; 202. Deletes `sso_request` rows older than 10 min. Blocked at ingress, called by CronJob. | `resource/AuthJobsEndpoints.kt:19` |
| http-endpoint | `POST /v1/admin/purge-inactive-users` | Hidden; 202. Deletes approvals for users inactive for 7 years. | `resource/AuthJobsEndpoints.kt:26` |
| http-endpoint | `GET /health`, `GET /info` | Actuator at base path `/` (exposure `info, health`) with liveness/readiness probes. | `src/main/resources/application.yml:57` |
| service | `hmpps-launchpad-auth` | Image `ghcr.io/ministryofjustice/hmpps-launchpad-auth`, port 8080; hosts `launchpad-auth[-dev\|-staging\|-preprod].hmpps.service.justice.gov.uk`. | `helm_deploy/hmpps-launchpad-auth/values.yaml`, `application.yml:80` |
| datastore | `client`, `sso_request`, `user_approved_client` | Owned PostgreSQL tables, Flyway-managed. | `src/main/resources/db/migration/default/` |
| other | CronJobs `purge-inactive-users-cronjob`, `purge-stale-sso-tokens` | Schedules from `purge_inactive_users_schedule` / `purge_stale_sso_tokens_schedule` (prod: `0 13 * * *` and `*/10 * * * *`). | `helm_deploy/hmpps-launchpad-auth/templates/`, `helm_deploy/values-prod.yaml` |
| other | Application Insights custom events | `TOKEN_GENERATED_VIA_AUTHORIZATION_CODE`, `TOKEN_GENERATED_VIA_REFRESH_TOKEN`, `LOGIN_SUCCESSFUL_BUT_PRISONER_RECORD_NOT_FOUND`. | `analytics/AppInsightEventType.kt` |

Issued token scopes: `user.basic.read`, `user.establishment.read`, `user.booking.read`, `user.clients.read`, `user.clients.delete` (`model/Scope.kt`). `dto/SarContentDto.kt` exists but no subject-access-request endpoint is wired in this repository.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | Azure AD (`azure.oauth2-base-url` = `https://login.microsoftonline.com`) | User is redirected to `{base}/{AZURE_TENANT_ID}/oauth2/v2.0/authorize` with `response_type=id_token`, `response_mode=form_post`, scope `openid email profile`. Return URL `azure.launchpad-redirectUri` = `<env host>/v1/oauth2/callback`. The returned id_token's `tid`, `nonce`, `preferred_username` are checked (signature is not verified in `IdTokenProcessor`). | `service/SsoLogInService.kt:59`, `service/IdTokenProcessor.kt:26` |
| service | HMPPS Auth (`hmpps.auth.url`, dev: `https://sign-in-dev.hmpps.service.justice.gov.uk/auth`) | `POST /oauth/token?grant_type=client_credentials` with Basic `HMPPS_AUTH_CLIENT_ID`/`HMPPS_AUTH_CLIENT_SECRET`; token cached 3540 s. | `service/integration/prisonerapi/model/HmppsAuthClient.kt:34`, `config/CacheConfig.kt` |
| service | Prison API (`hmpps.prison-api.url`, dev: `https://prison-api-dev.prison.service.justice.gov.uk`) | `GET /api/bookings/offenderNo/{id}?fullInfo=false&extraInfo=false&csraSummary=false`. 404 emits telemetry and a 404 error; 401 clears the token cache. | `.../model/PrisonApiClient.kt:85` |
| datastore | PostgreSQL | JDBC from `DB_ENDPOINT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSL_MODE`; secret `rds-postgresql-instance-output`. | `application.yml:14`, `values.yaml:59` |
| service | Azure Application Insights | `applicationinsights.json` agent config; `APPLICATIONINSIGHTS_CONNECTION_STRING` from secret `hmpps-launchpad-auth-application-insights`. | `helm_deploy/hmpps-launchpad-auth/values.yaml:47` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` 3.1.0 | HMPPS shared starter (health web clients etc.). | `build.gradle.kts:28` |
| package | `io.jsonwebtoken:jjwt-*` 0.13.0, `com.nimbusds:nimbus-jose-jwt` 10.10 | JWT signing/validation and JWK building. | `build.gradle.kts:18,31` |
| package | `org.springdoc:springdoc-openapi-starter-webmvc-ui` | OpenAPI docs (Swagger UI disabled). | `build.gradle.kts:24` |
| other | Config/secrets (names only) | `HMPPS_AUTH_CLIENT_ID`, `HMPPS_AUTH_CLIENT_SECRET`, `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `PRIVATE_KEY`, `PUBLIC_KEY`, `KID`, `DB_*`, `launchpad.auth.iss-url`, `azure.launchpad-redirectUri` (env profile yml). | `helm_deploy/hmpps-launchpad-auth/values.yaml:46`, `application-*.yml` |
| other | Also deployed: API gateway ingress | prod secondary ingress `hmpps-launchpad-auth-prod.apps.live.cloud-platform.service.justice.gov.uk` for API Gateway VPC link traffic. | `helm_deploy/values-prod.yaml:26` |
