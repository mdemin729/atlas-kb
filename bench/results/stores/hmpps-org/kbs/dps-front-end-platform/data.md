---
title: Data
summary: Which part holds which data in the DPS front-end platform (Redis caches, sessions, Contentful content) and how caseload and service-access data propagates between parts.
order: 50
sources:
  - hmpps-digital-prison-services/architecture.md
  - hmpps-micro-frontend-components/interfaces.md
  - hmpps-micro-frontend-components/components/user-access.md
  - hmpps-connect-dps-components/architecture.md
  - hmpps-prison-permissions-lib/interfaces.md
---

# Data

No part owns a database of record. Authoritative data lives in upstream HMPPS APIs and Contentful; the parts hold caches and session state.

| Data | Held by | Store | Notes |
|---|---|---|---|
| Sessions, token store | hmpps-digital-prison-services | Redis (ElastiCache) | Also in-process `HmppsCache` for Contentful results |
| `<user>_meta_data`, `<user>_<caseload>_allocation`, `activePrisonIds`, `applicationInfo`, sessions, system tokens | hmpps-micro-frontend-components | Redis | TTL `CACHE_TIMEOUT` default 600s; `activePrisonIds` 1 day |
| `applicationInfo` (`ServiceActiveAgencies[]`) | written by services cronjob, read by web app | Redis | Built from `activeAgencies` in other services' `/info` |
| Caseloads, active caseload, allocation job responsibilities | host app session | `req.session` | Filled by connect-dps-components from components `sharedData`, else Prison/Allocations API |
| Prisoner record and computed permissions | hmpps-prison-permissions-lib | per request (`res.locals.prisonerPermissions`) | Source is Prisoner Search API; no persistence |
| What's New, outage banner, managed pages, footer links | Contentful | external | Read by DPS and (footer links, flagged) by the components service |

Whether DPS and the components service share a Redis instance is not determined from the sources; each documents its own `REDIS_HOST`.

## Propagation of caseload data

```mermaid
flowchart LR
  mu["Manage Users API / Prison API"] --> mfc["components service<br/>(Redis meta_data)"]
  mfc -->|"meta.sharedData"| lib["connect-dps-components"]
  lib -->|"req.session, res.locals.user"| host["host app / DPS"]
  host -.->|"res.locals.user"| perms["permissions-lib"]
```

When a user switches caseload, the components service calls `PUT /api/users/me/activeCaseLoad` on Prison API as the user if none is active, and DPS also calls the same endpoint (`GET /change-caseload`); both documented in their [Interfaces](integration.md). The cache-invalidation path between them (the `caseloadChangeNotification` query) is documented only as a parameter, not in detail.
