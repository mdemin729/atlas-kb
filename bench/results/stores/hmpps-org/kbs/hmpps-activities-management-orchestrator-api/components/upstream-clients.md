---
title: Upstream clients, auth and retries
summary: WebClient setup, OAuth2 client_credentials registrations, timeouts, retry policy, health checks and error mapping for calls to Activities API, Prisoner Search API, Prison API and HMPPS Auth.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/config/WebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/client/RetryApiService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/health/HealthPingCheck.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/config/ActivitiesManagementOrchestratorApiExceptionHandler.kt
  - src/main/resources/application.yml
---

# Upstream clients, auth and retries

## Clients

| Client | Upstream call | Property prefix | Timeout default | OAuth registration |
|---|---|---|---|---|
| `ActivitiesApiClient` | `GET /event-review/v2/prison/{prisonCode}` | `activities.api` | `api.timeout` 20s | `activities-management-api` |
| `PrisonerSearchApiClient` | `POST /prisoner-search/prisoner-numbers` (batches of up to 1000), `POST /prisoner-search/match-prisoners?responseFields=prisonerNumber` | `prisoner-search.api` | 10s | `prisoner-search` |
| `PrisonApiClient` | `GET /api/agencies/{agencyId}` | `prison.api` | 20s | `prisoner` |

Beans are defined in `config/WebClientConfiguration.kt`, using `authorisedWebClient(...)` from the HMPPS Kotlin starter. All three registrations in `application.yml` use the `hmpps-auth` provider (`${hmpps.auth.url}/oauth/token`), `client_credentials` grant, scope `read`, and the same `system.client.id` / `system.client.secret`.

## Retry policy

`RetryApiService.getBackoffSpec` builds a Reactor exponential backoff. Each client reads `<prefix>.retry.max-retries` (default 2) and `<prefix>.retry.backoff-millis` (default 250). Only retried: `WebClientRequestException` (including as a cause) and `WebClientResponseException.BadGateway` (502). Other errors, including 5xx other than 502 and all 4xx, fail immediately. After exhaustion the original failure is rethrown.

## Health

`/health` includes `hmppsAuth` and `prisonerSearch` ping checks (`health/HealthPingCheck.kt`). Health WebClients for Activities API and Prison API are created in `WebClientConfiguration` but no `HealthPingCheck` component for them exists in the repository, so they are not part of health output as far as can be determined. Health timeout default 2s.

## Error mapping

`ActivitiesManagementOrchestratorApiExceptionHandler` returns the starter's `ErrorResponse`:

| Exception | Status |
|---|---|
| `ValidationException`, `MissingServletRequestParameterException`, `HttpMessageNotReadableException` | 400 |
| `AccessDeniedException` | 403 |
| `NoResourceFoundException`, upstream `WebClientResponseException.NotFound` | 404 |
| anything else (including other upstream errors) | 500 |

Note an upstream 404 (for example an unknown prison code at Prison API) surfaces as a 404 from this service.
