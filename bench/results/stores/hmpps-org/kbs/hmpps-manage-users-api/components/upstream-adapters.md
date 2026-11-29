---
title: Upstream adapters and WebClient configuration
summary: How outbound calls to Auth, external-users, NOMIS and Delius are built - service/user/system tokens, timeouts, retries, warm-up, error pass-through and username guards.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/config/AbstractWebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/config/AuthWebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/config/NomisWebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/config/ExternalUsersWebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/config/DeliusWebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/config/OAuth2ClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/adapter/WebClientUtils.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/adapter/
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/utils/UserContextFilter.kt
---

# Upstream adapters and WebClient configuration

All outbound HTTP goes through `adapter/*` services. Each one wraps a `WebClientUtils` (`adapter/WebClientUtils.kt`) that is bound to a particular `WebClient` bean. Controllers and services never use `WebClient` directly.

## Per-upstream configuration

`AbstractWebClientConfiguration(appContext, clientId)` reads every setting from properties prefixed with the `clientId`:

| Property | Use |
|---|---|
| `<id>.endpoint.url` | Base URL |
| `<id>.endpoint.timeout` | Connect and read timeout (`hmpps-auth` 8s; others 5s in `application.yml`) |
| `<id>.endpoint.extended-timeout` | NOMIS only, 3m, used for downloads |
| `<id>.health.timeout` | Health ping timeout (1s) |
| `<id>.client.client-id` / `client-secret` / `access-token-uri` | OAuth2 client-credentials registration |
| `<id>.max-retry-attempts` | Retries for GET helpers (2) |
| `<id>.enabled` | Whether to **warm up** the connection pool at startup (warm-up plus a `GET /health/ping`). It does not switch the client off |

The four configurations are `AuthWebClientConfiguration` (`hmpps-auth`), `NomisWebClientConfiguration` (`nomis`), `ExternalUsersWebClientConfiguration` (`external-users`) and `DeliusWebClientConfiguration` (`delius`). All of them share one Reactor Netty `ConnectionProvider` (max 500 connections, 20s idle, 60s lifetime).

The profile files `application-nomis.yml` and `application-delius.yml` set `nomis.enabled` / `delius.enabled` to `true`. `application-external-users.yml` sets `external.enabled`, which no configuration reads, so `external-users.enabled` stays at its default of `false` in deployed environments. This only affects warm-up.

## Three token modes

```mermaid
flowchart LR
  req["Inbound request<br/>Authorization header"] --> filter["UserContextFilter<br/>stores token in UserContext"]
  filter --> userClient["*UserWebClient<br/>forwards caller token"]
  oauth["AuthorizedClientManager<br/>client credentials, cached"] --> svcClient["*WebClient<br/>service token"]
  oauth --> sysClient["nomisSystemWebClient<br/>authorisedWebClient"]
  userClient --> upstream["Upstream API"]
  svcClient --> upstream
  sysClient --> upstream
```

| Mode | Built by | Beans | Used when |
|---|---|---|---|
| Service token | `getWebClient` with `ServletOAuth2AuthorizedClientExchangeFilterFunction` | `authWebClient`, `nomisWebClient`, `externalUsersWebClient`, `deliusWebClient` (+ `*WebClientUtils`) | Lookups the caller may not be allowed to make upstream, e.g. finding a user in every source, Auth token creation, Notify-related Auth calls |
| User token | `getWebClientWithCurrentUserToken`. Copies `UserContext.getAuthToken()` into `Authorization` | `authUserWebClient`, `nomisUserWebClient`, `nomisUserExtendedTimeoutWebClient`, `externalUsersUserWebClient` | Writes and admin views where the upstream should enforce the caller's own rights (role and group changes, user creation, searches) |
| System token | `getSystemTokenWebClient` → `authorisedWebClient` from hmpps-kotlin | `nomisSystemWebClient` | Bulk-job role assignment, which runs from an SQS listener with no inbound request (`RolesApiService.addRolesToUserAsSystem`) |

`OAuth2ClientConfiguration` builds one `InMemoryClientRegistrationRepository` from the Spring `spring.security.oauth2.client` properties (the `audit-api` registration) plus the `ClientRegistration` beans for each upstream. It wraps them in an `AuthorizedClientServiceOAuth2AuthorizedClientManager` that uses `ClientCachingOAuth2AuthorizedClientService`, so tokens are cached.

The service-or-user choice is made inside each adapter method. One case depends on the caller: `nomis.UserApiService.findUsersByFilter` uses the **service** client when the caller has `ROLE_STAFF_SEARCH` but neither `ROLE_MAINTAIN_ACCESS_ROLES_ADMIN` nor `ROLE_MAINTAIN_ACCESS_ROLES`. Otherwise it uses the user client (`adapter/nomis/UserApiService.kt:229`).

## WebClientUtils behaviour

- Every call is blocking (`.block()`).
- `get`, `getWithParams`, `getIgnoreError` and `getIfPresent` retry up to `max-retry-attempts` times, and only on `ReadTimeoutException` / `ConnectTimeoutException`. There is no backoff, and a TODO in the file mentions this. POST/PUT/PATCH/DELETE never retry.
- `getIgnoreError` turns **any** error into `null` after logging a warning. `getIfPresent` turns only a 404 into `null`. This difference matters: `UserService.usersHaveIMSRole` uses the `IfPresent` variants so that an upstream 5xx fails the request instead of reporting "user lacks role".
- `postWithResponse(..., status, newException)` maps a given HTTP status to a domain exception, e.g. NOMIS 409 → `UserExistsException` when creating DPS users.
- Query parameters given as collections are expanded into repeated parameters, and `null` values become bare keys (`buildURI`).

## Adapter inventory

| Package | Classes (bean name) | Upstream |
|---|---|---|
| `adapter/auth` | `AuthApiService` | HMPPS Auth `/api/*`: tokens, auth email, Azure users, services, user ids, prison-user email, external-user sync, user search, allowlist |
| `adapter/external` | `UserApiService` (`externalUserApiService`), `UserSearchApiService`, `UserRolesApiService`, `UserGroupApiService`, `GroupsApiService`, `RolesApiService` (`externalRolesApiService`), `EmailDomainApiService`, `VerifyEmailDomainApiService` | hmpps-external-users-api |
| `adapter/nomis` | `UserApiService` (`nomisUserApiService`), `RolesApiService` (`nomisRolesApiService`), `CaseloadsApiService`, `ReferenceDataApiService` | nomis-user-roles-api |
| `adapter/delius` | `UserApiService` | hmpps-auth-and-delius `GET /user/{username}` |
| `adapter/email` | `EmailAdapter`, `NotificationService` | GOV.UK Notify (and HMPPS Auth for link tokens) |

## Non-obvious adapter rules

- **Username guards.** The NOMIS and Delius lookups return `null` without calling upstream when the username contains `@`. NOMIS uppercases usernames. Some NOMIS methods (`findUserByUsernameWithError`, `findUserDetailsByUsername`) throw `EntityNotFoundException` instead. `findUserDetailsByEmail` requires an `@`.
- **Azure users** are looked up in HMPPS Auth only when the username parses as a UUID (`AuthApiService.findAzureUserByUsername`).
- **Delius role mapping.** Delius returns role codes such as `CTRBT001`, and `DeliusRoleMappings` (`delius.roles.mappings`, set from the `DELIUS_ROLES_MAPPINGS_*` environment variables in Helm) maps them to lists of `ROLE_*` authorities. The keys are uppercased and `.` is replaced with `_`. Unmapped codes are dropped. Delius usernames are uppercased and emails lowercased.
- **Role name length.** NOMIS role names are cut to 30 characters (`nomisRoleName()`). The NOMIS flag `adminRoleOnly` is `true` unless the admin types include `DPS_LSA`. When a role is sent to external-users with `DPS_LSA`, `DPS_ADM` is added automatically.
- **Email notifications** (`NotificationService`) ask HMPPS Auth for a token and build links of the form `${hmpps-auth.external.endpoint.url}/initial-password?token=...` or `/verify-email-confirm?token=...`. If Notify fails, `EmailAdapter` records a `<eventPrefix>Failure` telemetry event and rethrows.

## How upstream errors reach the caller

`config/ManageUsersApiExceptionHandler.kt` maps errors as follows:

- `WebClientResponseException` passes the **upstream status code and body through unchanged**. A 403 or 404 from nomis-user-roles-api therefore reaches the caller as is.
- Other `WebClientException`s (timeouts, connection failures) become 500.
- `UserExistsException` becomes 409 `USER_EXISTS`, and `HmppsValidationException` (bad email domain) becomes 409.
- `EntityNotFoundException` becomes 404.
- `ValidEmailException`, `EmailException` and `ValidationException` become 400.
- `AccessDeniedException` becomes 403.

## Health checks

`health/DeliusApiHealthCheck`, `NomisApiHealthCheck`, `ExternalUsersApiHealthCheck` and `HmppsAuthHealthCheck` each extend `HealthPingCheck` on the matching `*HealthWebClient`, so `/health` reports each upstream's `/health/ping`.
