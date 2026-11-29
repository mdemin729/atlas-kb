---
title: Architecture
summary: Context, module structure, design decisions and directory layout of the Express/Nunjucks UI that shows prison video-conference schedules and room availability.
order: 10
sources:
  - server/app.ts
  - server/routes/index.ts
  - server/services/index.ts
  - server/data/index.ts
  - server/config.ts
  - helm_deploy/hmpps-video-conference-schedule-ui/values.yaml
---
# Architecture

## Context

A server-rendered web application with no database of its own. It aggregates data from several HMPPS APIs and renders it for prison staff. Users sign in through HMPPS Auth (OAuth2) and need `ROLE_PRISON` (`server/app.ts:44`).

```mermaid
flowchart LR
  staff["Prison staff (browser)"]
  ui["hmpps-video-conference-schedule-ui<br/>Express + Nunjucks"]
  auth["HMPPS Auth"]
  tv["Token Verification API"]
  fc["Frontend Components API"]
  bvls["Book A Video Link API"]
  aaa["Activities And Appointments API"]
  ov["Official Visits API"]
  lip["Locations Inside Prison API"]
  ps["Prisoner Search API"]
  pr["Prison Register API"]
  pa["Prison API"]
  mu["Manage Users API"]
  redis[("Redis (sessions, tokens)")]
  sqs["HMPPS audit SQS queue"]
  ai["Application Insights"]
  staff --> ui
  ui --> auth
  ui --> tv
  ui --> fc
  ui --> bvls
  ui --> aaa
  ui --> ov
  ui --> lip
  ui --> ps
  ui --> pr
  ui --> pa
  ui --> mu
  ui --> redis
  ui --> sqs
  ui --> ai
```

## Components

| Layer | Location | Role |
|---|---|---|
| Entry / app factory | `server/index.ts`, `server/app.ts` | Builds the Express app and the middleware chain |
| Middleware | `server/middleware/` | Auth, CSRF, session, flash, health, security headers, prison lookup, filter reset, page-view audit |
| Routes / handlers | `server/routes/journeys/` | One class per page implementing `PageHandler` (`GET`, optional `POST`, `BODY` validation class) |
| Services | `server/services/` | Business logic; wired in `server/services/index.ts` |
| Data clients | `server/data/` | One `RestClient` subclass per upstream API, plus Redis and token store |
| Views | `server/views/` | Nunjucks templates (`pages/`, `partials/`) |
| Frontend assets | `assets/js`, `assets/scss`, `esbuild/` | Client JS/SCSS bundled with esbuild |

Services: `ScheduleService` (daily schedule, merges sources), `AppointmentService`, `ReferenceDataService`, `OfficialVisitsService`, `RoomAvailabilityService`, `PrisonService`, `TelemetryService`, plus `auditService` from `@ministryofjustice/hmpps-audit-client`. See [Daily schedule](components/daily-schedule.md) and [Room availability](components/room-availability.md).

### Middleware order (`server/app.ts`)

App Insights, health checks (`/health`, `/info`, `/ping` before auth), web security, session, request parsing, static resources, Nunjucks, authentication, `authorisationMiddleware(['ROLE_PRISON'])`, CSRF, flash, current user, DPS frontend components (header/footer fetched for every GET), caseload retrieval, `resetFilterIfRequired`, `populatePrisonConfig`, routes, 404, error handler.

## Key design decisions

- **Stateless aggregation UI.** All domain data comes from upstream APIs; the only state is the web session (Redis in deployed envs, in-memory otherwise: `server/data/index.ts`).
- **System-token calls on behalf of a user.** Every client calls with `asSystem(user.username)` (client-credentials token, username passed along) rather than forwarding the user token.
- **Active caseload drives scope.** Prison is `user.activeCaseLoadId`; `populatePrisonConfig` loads the Book A Video Link prison record into `req.middleware.prison`.
- **Feature toggles via env** (`config.featureToggles` in `server/config.ts`) choose the room-availability implementation (timeline > weekly > daily) and whether official visits are merged in. `FEATURE_AVAILABILITY_CHECKER_PRISONS` restricts the weekly checker to listed prison codes (others get 404).
- **Filters in session.** Daily-schedule filters are stored in `req.session.journey.scheduleFilters` and reset when the caseload changes.
- **Config fail-fast.** `get()` in `server/config.ts` throws in production when a `requiredInProduction` variable is missing.

## Directory map

| Path | Contents |
|---|---|
| `server/` | Application code (see above) |
| `server/@types/` | Hand-maintained TS types for each upstream API |
| `server/utils/` | Nunjucks setup, App Insights, time-slot and date helpers |
| `assets/` | Client JS, SCSS, images |
| `esbuild/` | Build scripts |
| `integration_tests/` | Playwright specs, page objects, Wiremock stubs (`mockApis/`) |
| `helm_deploy/` | Helm chart values per environment |
| `.github/workflows/` | CI/CD and security scans |
