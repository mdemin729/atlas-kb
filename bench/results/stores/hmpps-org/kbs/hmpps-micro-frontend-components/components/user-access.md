---
title: User access and services
summary: How UserService derives caseloads, allocation policies and the list of DPS services a user sees, with caching, error limits and the cronjob-fed active-agency store.
order: 30
sources:
  - server/services/userService.ts
  - server/services/utils/getServicesForUser.ts
  - server/services/utils/roles.ts
  - server/@types/activeAgencies.ts
  - scripts/getReleaseStatus.ts
  - server/data/prisonRegisterStore.ts
---

# User access and services

## Flow

```mermaid
sequenceDiagram
  participant c as Consumer app
  participant r as componentRoutes
  participant u as UserService
  participant redis as Redis
  participant mu as Manage Users API
  participant p as Prison API
  participant a as Allocations API
  participant l as Locations Inside Prison API
  participant pr as Prison Register API
  c->>r: GET /components with x-user-token
  r->>u: getPrisonUserAccess (nomis users only)
  u->>redis: get username_meta_data
  alt cached with one caseload and same roles
    u-->>r: cached access
  else
    u->>mu: GET /prisonusers/username/caseloads
    opt no active caseload
      u->>p: PUT /api/users/me/activeCaseLoad as user
    end
    u->>pr: GET /prisons (cached in Redis activePrisonIds, 1 day)
    u->>l: GET /locations/prison/id/residential-first-level
    u->>a: GET /prisons/id/staff/staffId/job-classifications
    u->>redis: set username_meta_data
    u-->>r: caseLoads, activeCaseLoad, services, policies
  end
```

## Rules

- Redis keys: `<username>_meta_data`, `<username>_<caseLoadId>_allocation`, `activePrisonIds`, `applicationInfo`. TTL is `CACHE_TIMEOUT` (default 600s) except `activePrisonIds` (1 day).
- Cache is reused when caseloads/active caseload/roles are unchanged.
- After `API_ERROR_LIMIT` (100) errors, default empty access is returned for `API_COOL_OFF_MINUTES` (5).
- Locations are only fetched when the active caseload is an active prison in Prison Register and its function isn't `ADMIN`.
- System-level calls use client credentials (`asSystem()`); only `setActiveCaseload` uses the user's token.

## Services list

`getServicesForUser` (`server/services/utils/getServicesForUser.ts`) holds the master array of ~60 services (`id`, `heading`, `description`, `href`, `navEnabled`, `enabledForCurrentUser`). Eligibility mixes:

- Role checks (`Role` enum in `server/services/utils/roles.ts`),
- per-prison feature flags (env `*_ENABLED_PRISONS`, `***` = all),
- the `applicationInfo` cache (when `FEATURE_SERVICES_STORE_ENABLED=true`), falling back to legacy env config where one exists.

Result is filtered and sorted by heading. To add a service: add its URL to `server/config.ts` `serviceUrls`, helm values, and an entry here.

## applicationInfo cronjob

`scripts/getReleaseStatus.ts` iterates `endpoints` (service name plus `urlEnv` or per-env `infoUrl`), GETs `<url>/info` (2 retries), validates `activeAgencies` array, merges with the previously stored value (keeps old data for failing apps), and writes `applicationInfo` to Redis as `ServiceActiveAgencies[]`. Apps listed in `INFO_DISABLED_APPS` are skipped. Errors are reported to Sentry.
