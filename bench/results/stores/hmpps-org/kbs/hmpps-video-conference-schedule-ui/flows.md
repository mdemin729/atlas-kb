---
title: Runtime flows
summary: Sequence diagrams for sign-in/authorisation and for rendering the daily schedule, the two main runtime paths of the UI.
order: 40
sources:
  - server/middleware/setUpAuthentication.ts
  - server/middleware/authorisationMiddleware.ts
  - server/services/scheduleService.ts
  - server/app.ts
---
# Runtime flows

## Sign-in and authorisation

```mermaid
sequenceDiagram
  participant b as Browser
  participant ui as UI
  participant auth as HMPPS Auth
  participant tv as Token Verification API
  b->>ui: GET /
  ui->>b: redirect /sign-in (returnTo saved in session)
  b->>auth: /oauth/authorize
  auth->>b: redirect /sign-in/callback
  b->>ui: GET /sign-in/callback
  ui->>auth: POST /oauth/token
  ui->>b: redirect to returnTo
  b->>ui: GET /
  ui->>tv: verify token (when TOKEN_VERIFICATION_ENABLED)
  ui->>ui: require ROLE_PRISON in JWT authorities
```

Missing role redirects to `/authError`. Sign-out destroys the session and redirects to HMPPS Auth `/sign-out`.

## Daily schedule request

```mermaid
sequenceDiagram
  participant b as Browser
  participant ui as UI
  participant fc as Frontend Components API
  participant pa as Prison API
  participant bvls as Book A Video Link API
  participant aaa as Activities And Appointments API
  participant ps as Prisoner Search API
  participant mu as Manage Users API
  b->>ui: GET / with date
  ui->>fc: header and footer components
  ui->>pa: caseload data
  ui->>bvls: GET /prisons/id
  par schedule sources
    ui->>aaa: POST /appointments/prison/search
    ui->>bvls: GET /schedule/prison/id
  end
  ui->>ps: POST /prisoner-search/prisoner-numbers
  ui->>mu: GET /users/username for cancelled items
  ui->>b: rendered dailySchedule page
```

Reference data (locations, courts, probation teams, cells) is fetched in parallel by `DailyScheduleHandler`; see [Daily schedule](components/daily-schedule.md). Page views are audited via `logPageViewMiddleware` to the audit SQS queue.
