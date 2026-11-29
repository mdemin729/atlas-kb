---
title: Downstream API clients
summary: How server/data builds REST clients, token handling and caching, health checks, timeouts, and which service class uses which upstream API.
order: 30
sources:
  - server/data/index.ts
  - server/data/restClient.ts
  - server/data/hmppsAuthClient.ts
  - server/data/tokenStore.ts
  - server/services/prisonerCellAllocationService.ts
  - server/config.ts
---

# Downstream API clients

Each upstream has a class in `server/data/` named `<Thing>ApiClient`, constructed once in `dataAccess()` (`server/data/index.ts`). Clients are stateless: each method takes a bearer `token` and creates a `RestClient(name, config.apis.<x>, token)` (`server/data/restClient.ts`), which wraps superagent with `agentkeepalive`, per-API `timeout.response/deadline`, and `restClientMetricsMiddleware` for Prometheus timing.

## Client to service mapping

| Client | Upstream | Used by |
|---|---|---|
| `CellMovementsApiClient` | hmpps-change-someones-cell-api | `PrisonerCellAllocationService` (`moveToCell`, `moveToCellSwap`, `getCellMoveReasonTypes`) |
| `LocationsInsidePrisonApiClient` | locations-inside-prison-api | `PrisonerCellAllocationService`, `LocationService` (cells with capacity, location groups, reception occupancy) |
| `PrisonerSearchApiClient` | prisoner-search | `PrisonerCellAllocationService.searchInmates`, `PrisonerDetailsService` |
| `PrisonApiClient` | prison-api | `PrisonerDetailsService`, cell history for recent moves, CSRA lists, images |
| `AlertsApiClient` | alerts-api | reception roll alerts |
| `NonAssociationsApiClient` | non-associations-api | `NonAssociationsService` |
| `ManageUsersApiClient` | manage-users-api | `UserService` |
| `PrisonRegisterApiClient` | prison-register | `LocationService` |
| `FeComponentsClient` | frontend-components | `FeComponentsService` / `getFeComponents` middleware |
| `GoogleAnalyticsClient` | Google Analytics | `AnalyticsService` |
| `HmppsAuthClient` | hmpps-auth | `populateClientToken` middleware |

## Token handling

`HmppsAuthClient.getSystemClientToken(username)` requests `grant_type=client_credentials` (adding `username` if present) from `${HMPPS_AUTH_URL}/oauth/token` using `SYSTEM_CLIENT_ID`/`SYSTEM_CLIENT_SECRET`. The result is cached through `TokenStore` in Redis keyed by username (`%ANONYMOUS%` when absent) with TTL `expires_in - 60` seconds. `populateClientToken` runs after authentication and stores it in `res.locals.systemClientToken`; controllers pass that to services. Because the token carries the username, upstream NOMIS audit and case notes are attributed to the staff member.

## Timeouts

Defaults (ms, overridable by `<API>_TIMEOUT_RESPONSE/DEADLINE` env vars): prisoner-search 2000, token verification 5000, cell movements 15000, everything else 10000 (`server/config.ts`). `COMPONENT_API_TIMEOUT_SECONDS` is actually used as milliseconds despite its name.

## Non-obvious behaviour

- `CellMovementsApiClient.getCellMoveReasons` returns reasons already ordered and including retired ones (`active: false`); callers must not sort, and must filter on `active` only when offering a choice (`server/data/cellMovementsApiClient.ts:84`).
- Move errors are surfaced as `error.status` (400, 409, 423) and handled in `confirmCellMove.ts` and `confirmReceptionMove.ts`.
- Analytics failures are swallowed with a warning log; they never block a move.
- Health: only five API checks plus optional token verification appear in `/health` (`server/services/healthCheck.ts`); prison-api, prisoner-search, alerts and non-associations are not health-checked.
