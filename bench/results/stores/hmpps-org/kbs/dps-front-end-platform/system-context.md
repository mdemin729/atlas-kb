---
title: System context
summary: C4 level 1 view of the DPS front-end platform - the staff users, host apps and external systems around the DPS homepage, shared components service and the two shared libraries.
order: 10
sources:
  - hmpps-digital-prison-services/architecture.md
  - hmpps-micro-frontend-components/architecture.md
  - hmpps-connect-dps-components/architecture.md
  - hmpps-prison-permissions-lib/architecture.md
---

# System context

The DPS front-end platform is four parts: one user-facing web app (the DPS landing service), one runtime service (shared header/footer), and two npm libraries embedded in HMPPS web apps. The libraries run inside other applications' processes, so the "system" boundary spans deployables and code that ships into other teams' apps.

## Context diagram

```mermaid
flowchart LR
  staff["Prison staff (browser)"]
  hostApps["Other HMPPS web apps<br/>(Express, hmpps-template-typescript)"]
  subgraph platform["DPS front-end platform"]
    dps["hmpps-digital-prison-services<br/>(DPS homepage)"]
    mfc["hmpps-micro-frontend-components<br/>(header/footer service)"]
    connect["hmpps-connect-dps-components<br/>(npm library)"]
    perms["hmpps-prison-permissions-lib<br/>(npm library)"]
  end
  auth["HMPPS Auth"]
  prisonApis["Prison API, Manage Users API,<br/>Allocations API, Locations Inside Prison API,<br/>Prison Register API"]
  search["Prisoner Search API"]
  hm["Health and Medication API"]
  cf["Contentful"]
  gotenberg["Gotenberg"]
  audit["Audit SQS queue"]
  redis["Redis"]
  staff --> dps
  staff --> hostApps
  dps --> connect
  hostApps --> connect
  hostApps --> perms
  connect -->|"GET /components"| mfc
  perms -->|"GET /prisoner/{prisonerNumber}"| search
  dps --> auth
  dps --> prisonApis
  dps --> search
  dps --> hm
  dps --> cf
  dps --> gotenberg
  dps --> audit
  dps --> redis
  mfc --> auth
  mfc --> prisonApis
  mfc --> cf
  mfc --> redis
```

## People and external actors

| Actor | Interaction | Source |
|---|---|---|
| HMPPS prison staff | Use the DPS homepage, prisoner search, caseload switching and diet report; see the shared header/footer on every DPS app | [DPS › Architecture](../hmpps-digital-prison-services/architecture.md) |
| Developers of HMPPS web apps | Install `@ministryofjustice/hmpps-connect-dps-components` (via `npx` installer) and `@ministryofjustice/hmpps-prison-permissions-lib` | [connect-dps-components › Interfaces](../hmpps-connect-dps-components/interfaces.md), [permissions-lib › Interfaces](../hmpps-prison-permissions-lib/interfaces.md) |
| Developers previewing components | Browse `/develop` on the components service | [micro-frontend-components › Interfaces](../hmpps-micro-frontend-components/interfaces.md) |

## External systems and what crosses the boundary

| External system | Used by | What flows | Source |
|---|---|---|---|
| HMPPS Auth | all four (permissions-lib and connect-dps-components only through the host's `AuthenticationClient`) | OAuth2 sign-in, JWKS for token validation, client-credentials tokens | [DPS › Interfaces](../hmpps-digital-prison-services/interfaces.md), [micro-frontend-components › Interfaces](../hmpps-micro-frontend-components/interfaces.md) |
| Prison API | DPS, components service, connect-dps-components | roll count, caseloads, active caseload switch | see [Integration](integration.md) |
| Allocations API | components service, connect-dps-components | staff job classifications | [Integration](integration.md) |
| Prisoner Search API | DPS, permissions-lib | prisoner lookups | [Integration](integration.md) |
| Contentful | DPS, components service | What's New, outage banner, managed pages, footer links | [DPS › Interfaces](../hmpps-digital-prison-services/interfaces.md) |
| Health and Medication API, Gotenberg, audit SQS | DPS | diet report data, PDF render, audit events | [DPS › Interfaces](../hmpps-digital-prison-services/interfaces.md) |
| Other HMPPS services' `/info` | components service cronjob | `activeAgencies` per service | [micro-frontend-components › User access](../hmpps-micro-frontend-components/components/user-access.md) |
| Redis | DPS, components service | sessions and caches (separate use per part; shared instance not determined) | [Data](data.md) |

See [Containers](containers.md) for the parts and [Flows](flows.md) for end-to-end scenarios.
