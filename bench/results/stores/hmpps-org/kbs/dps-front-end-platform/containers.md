---
title: Containers
summary: C4 level 2 - the four parts (two deployables, two npm libraries), how they are grouped, and a table of every relationship between them with confidence and evidence.
order: 20
sources:
  - hmpps-digital-prison-services/index.md
  - hmpps-digital-prison-services/architecture.md
  - hmpps-micro-frontend-components/architecture.md
  - hmpps-connect-dps-components/architecture.md
  - hmpps-prison-permissions-lib/architecture.md
---

# Containers

## Grouping

| Group | Part | Kind | Responsibility |
|---|---|---|---|
| Deployed services | [hmpps-digital-prison-services](../hmpps-digital-prison-services/index.md) | Express 5 web app + Gotenberg sidecar (Helm, 4 replicas) | DPS homepage, prisoner search, caseload switch, diet report, Contentful pages |
| Deployed services | [hmpps-micro-frontend-components](../hmpps-micro-frontend-components/index.md) | Express 5 web app + Kubernetes cronjob (same image) | Renders shared header/footer HTML and user `meta` (caseloads, services, CSP) |
| Libraries (run in host apps) | [hmpps-connect-dps-components](../hmpps-connect-dps-components/index.md) | npm package + install CLI | Client middleware that calls the components service and injects header/footer |
| Libraries (run in host apps) | [hmpps-prison-permissions-lib](../hmpps-prison-permissions-lib/index.md) | npm package | Prisoner data read/edit/delete permission rules |

All four repositories are under `ministryofjustice` on GitHub. A common team is not stated in the sources.

## Diagram

```mermaid
flowchart LR
  subgraph deployed["Deployed services"]
    dps["hmpps-digital-prison-services"]
    mfc["hmpps-micro-frontend-components"]
    cron["services cronjob"]
  end
  subgraph libs["npm libraries"]
    connect["hmpps-connect-dps-components"]
    perms["hmpps-prison-permissions-lib"]
  end
  hosts["Other HMPPS web apps"]
  dps -->|"embeds package"| connect
  hosts -->|"embeds package"| connect
  hosts -->|"embeds package"| perms
  connect -->|"GET /components"| mfc
  cron -.->|"same image"| mfc
  dps -.->|"COMPONENT_API_URL"| mfc
```

## Relationships

| Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|
| Uses the library | hmpps-digital-prison-services | hmpps-connect-dps-components | npm package `@ministryofjustice/hmpps-connect-dps-components` (`getFrontendComponents`) | confirmed | DPS lists the package in [Interfaces](../hmpps-digital-prison-services/interfaces.md); library [provides it](../hmpps-connect-dps-components/interfaces.md) |
| Fetches header/footer | hmpps-connect-dps-components | hmpps-micro-frontend-components | HTTP `GET /components` with `x-user-token` | confirmed | [connect Interfaces](../hmpps-connect-dps-components/interfaces.md); [components Interfaces](../hmpps-micro-frontend-components/interfaces.md) names the library as known consumer |
| Names the service | hmpps-connect-dps-components | hmpps-micro-frontend-components | service `hmpps-micro-frontend-components` (host `componentApiConfig`) | confirmed | same pages |
| DPS reaches the components service | hmpps-digital-prison-services | hmpps-micro-frontend-components | DPS consumes service `hmpps-digital-prison-services-components` (`COMPONENT_API_URL`), via the library's middleware | inferred | DPS names it differently; library's patch also uses `COMPONENT_API_URL`; DPS [architecture](../hmpps-digital-prison-services/architecture.md) calls it "DPS frontend components API" |
| Permission lookups | hmpps-prison-permissions-lib | Prisoner Search API (external) | `GET /prisoner/{prisonerNumber}` | external | [permissions-lib Interfaces](../hmpps-prison-permissions-lib/interfaces.md) |
| Permissions lib expects caseload data | hmpps-prison-permissions-lib | hmpps-connect-dps-components | host `res.locals.user` fields (`caseLoads`, `activeCaseLoad`, `activeCaseLoadId`) populated e.g. by connect middleware | inferred | permissions-lib README example only; connect side [writes the same keys](../hmpps-connect-dps-components/interfaces.md) |
| Cronjob feeds service | services cronjob | hmpps-micro-frontend-components | Redis key `applicationInfo` | confirmed | both within one repo ([user access](../hmpps-micro-frontend-components/components/user-access.md)) |

No source documents `hmpps-digital-prison-services` using `hmpps-prison-permissions-lib`, and no source in this system documents any consumer of it; its consumers (Prisoner Profile and Contacts UI are mentioned in its [architecture](../hmpps-prison-permissions-lib/architecture.md)) are outside this system.

See [Integration](integration.md) for contract detail.
