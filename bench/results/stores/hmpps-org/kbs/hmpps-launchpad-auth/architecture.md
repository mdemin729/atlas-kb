---
title: Architecture
summary: Context, component view and design decisions of the Launchpad Auth Spring Boot service, an OAuth2/OIDC authorization-code provider that federates login to Azure AD and enriches tokens from Prison API.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/config/SecurityConfig.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/service/SsoLogInService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/service/token/TokenService.kt
  - helm_deploy/hmpps-launchpad-auth/values.yaml
---

# Architecture

## Context

`hmpps-launchpad-auth` is a single deployable Spring Boot (Kotlin) service. It acts as an OpenID Connect–style identity provider ("Launchpad") for third-party and first-party client applications used by prisoners. Users are authenticated by delegating to Azure AD (Microsoft Entra), then the service issues its own RS256-signed `id_token`, `access_token` and `refresh_token`, with claims populated from Prison API.

```mermaid
flowchart LR
    user["Prisoner (browser)"]
    clientApp["Registered client application"]
    subgraph auth["hmpps-launchpad-auth"]
      svc["Spring Boot service<br/>port 8080"]
      db[("PostgreSQL<br/>client, sso_request, user_approved_client")]
    end
    azure["Azure AD<br/>login.microsoftonline.com"]
    hmppsAuth["HMPPS Auth<br/>sign-in-*.hmpps.service.justice.gov.uk/auth"]
    prisonApi["Prison API<br/>prison-api-*.prison.service.justice.gov.uk"]
    appins["Azure Application Insights"]
    cron["Kubernetes CronJobs"]

    user --> clientApp
    clientApp -->|"authorize, token, clients"| svc
    user -->|"browser redirects"| svc
    svc -->|"redirect + form_post callback"| azure
    svc --> db
    svc -->|"client_credentials token"| hmppsAuth
    svc -->|"GET /api/bookings/offenderNo/id"| prisonApi
    svc -.->|"telemetry"| appins
    cron -->|"POST /v1/admin/purge-*"| svc
```

## Components

All code lives under `src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/`.

| Package | Responsibility |
|---|---|
| `resource` | REST controllers: `AuthController` (`/v1/oauth2/authorize`, `/callback`, `/authorize-client`), `TokenController` (`/v1/oauth2/token`), `UserApprovedClientController` (`/v1/users/{user-id}/clients`), `JwkController` (`/.well-known/jwks.json`), `AuthJobsEndpoints` (`/v1/admin/*`). |
| `service` | `SsoLogInService` (login orchestration), `SsoRequestService`, `ClientService`, `UserApprovedClientService`, `IdTokenProcessor` (reads Azure id_token), `JwkService`, `SandboxSsoService`. |
| `service.token` | `TokenService` plus payload builders (`IdTokenPayload`, `AccessTokenPayload`, `RefreshTokenPayload`) and `TokenGenerationAndValidation` (jjwt signing). |
| `service.authentication` | `BasicAuthentication` (client id/secret, BCrypt) and `TokenAuthentication` (Bearer access token) behind the `Authentication` interface. |
| `service.integration.prisonerapi` | `HmppsAuthClient` (cached client-credentials token), `PrisonApiClient`, `PrisonerApiServiceImpl`. |
| `model`, `repository` | JPA entities `Client`, `SsoRequest`, `UserApprovedClient` and Spring Data repositories. |
| `config` | Security, cache (Ehcache via JCache), WebClient health clients, OpenAPI, exception handler. |
| `analytics` | `TelemetryService` and `AppInsightEventType` custom events. |

See [Flows](flows.md) for the runtime sequences and [Data model](data-model.md) for storage.

## Key design decisions

- **Federated login, own tokens.** Azure AD only proves who the user is (`preferred_username` local part becomes the user/prisoner id, validated by `UserIdValidator`). Launchpad then issues its own JWTs signed with `PRIVATE_KEY`; verifiers fetch the public key from `/.well-known/jwks.json` (`JwkService`).
- **Stateless-ish authorization state in the DB.** The OAuth `state` sent to Azure is the `sso_request.id`; the authorization code is a UUID stored in `sso_request` and deleted on exchange. Stale rows are purged by a cron job (10-minute TTL, `SsoRequestService.deleteOldSsoRequests`).
- **Own security, not Spring Security filters.** `SecurityConfig` makes Spring Security ignore `/v1/**` and `/.well-known/jwks.json`; each controller authenticates itself (Basic for `/token`, Bearer for client-management endpoints).
- **Admin endpoints protected at the ingress.** `/v1/admin/` is `deny all` / 401 in the nginx snippet in `helm_deploy/hmpps-launchpad-auth/values.yaml`; the CronJobs call the in-cluster service `http://hmpps-launchpad-auth` directly.
- **Sandbox clients.** `Client.sandbox = true` skips Azure and Prison API and uses the fixed user `LAUNCHPADAUTHTESTUSER` (`SandboxSsoService`) so third parties can integration-test.
- **Scope-gated claims.** `id_token` includes name claims only with `user.basic.read`, `booking` with `user.booking.read`, `establishment` with `user.establishment.read`. Establishments come from a static `launchpad.auth.agencies` map in `application.yml`; unknown agency ids cause a 500 ("Establishment not yet implemented").
- **Per-environment Flyway locations.** Default `db/migration/default`; the `dev` profile uses `db/migration/dev`, which also seeds a Launchpad homepage client.
- **Client registrations are data.** Clients are rows in `client`; there is no API to create them in this repository (not determined from the repository how they are provisioned in non-dev environments).

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/...` | Application code described above |
| `src/main/resources` | `application*.yml` per profile, Flyway SQL, `templates/user_approval.html` (Thymeleaf consent page), `logback-spring.xml` |
| `src/test/kotlin` | Unit and integration tests (Testcontainers Postgres, WireMock) |
| `helm_deploy/` | Helm chart, per-env values, CronJob templates, API gateway ingress |
| `.github/workflows/` | CI/CD and security scans |
| `Dockerfile`, `docker-compose.yml`, `init-for-dev-only.sql` | Container build and local stack |
