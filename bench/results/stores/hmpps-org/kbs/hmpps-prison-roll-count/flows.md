---
title: Runtime flows
summary: Sequence diagrams for sign-in and for rendering the establishment roll and the In Today page.
order: 50
sources:
  - server/middleware/setUpAuthentication.ts
  - server/services/establishmentRollService.ts
  - server/services/movementsService.ts
---

# Runtime flows

## Sign-in

```mermaid
sequenceDiagram
  participant u as Browser
  participant app as Roll count app
  participant auth as HMPPS Auth
  participant tv as Token Verification API
  u->>app: GET /
  app->>u: 302 /sign-in (returnTo saved)
  u->>auth: GET /oauth/authorize
  auth->>u: 302 /sign-in/callback with code
  u->>app: GET /sign-in/callback
  app->>auth: POST /oauth/token
  app->>u: 302 returnTo
  u->>app: GET /
  app->>tv: verify token
```

## Establishment roll (`GET /`)

```mermaid
sequenceDiagram
  participant u as Browser
  participant app as Controller and services
  participant loc as Locations Inside Prison API
  participant pa as Prison API
  u->>app: GET /
  app->>loc: GET /prison-configuration/{caseload}
  alt resiLocationServiceActive is ACTIVE
    app->>loc: GET /prison/roll-count/{caseload}
  else not active
    app->>pa: GET /api/prison/roll-count/{caseload}
  end
  app->>u: render pages/establishmentRoll
```

The configuration lookup is repeated by the controller to decide `useWorkingCapacity` and `displayOvernights` (needs `FLAG_E_ROLL_REBUILD`).

## In Today (`GET /in-today`)

```mermaid
sequenceDiagram
  participant u as Browser
  participant app as MovementsService
  participant pa as Prison API
  participant ps as Prisoner Search API
  u->>app: GET /in-today?arrivalType=transfersIn&page=2
  app->>pa: GET /api/movements/{caseload}/in/{today}
  par
    app->>ps: POST /prisoner-search/prisoner-numbers
  and
    app->>pa: POST /api/movements/offenders (ADM only)
  end
  app->>app: infer arrival type, sort, filter, paginate
  app->>u: render pages/inToday
```
