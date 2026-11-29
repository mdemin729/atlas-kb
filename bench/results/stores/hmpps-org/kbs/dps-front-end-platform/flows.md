---
title: Flows
summary: End-to-end scenarios across the DPS front-end platform - a DPS homepage view with shared header/footer, the components service resolving user access, fallback when it is down, and a permission check.
order: 40
sources:
  - hmpps-digital-prison-services/flows.md
  - hmpps-connect-dps-components/flows.md
  - hmpps-micro-frontend-components/components/user-access.md
  - hmpps-prison-permissions-lib/flows.md
  - hmpps-prison-permissions-lib/architecture.md
---

# Flows

## 1. DPS homepage with shared header and footer

DPS runs `getFrontendComponents` (GET requests not under `/api`) after authentication, then loads caseload data, then renders. See [DPS › Architecture](../hmpps-digital-prison-services/architecture.md) for the order.

```mermaid
sequenceDiagram
  participant b as Browser
  participant dps as hmpps-digital-prison-services
  participant lib as connect-dps-components
  participant mfc as hmpps-micro-frontend-components
  participant prison as Prison API
  participant cf as Contentful
  b->>dps: GET /
  dps->>lib: getFrontendComponents middleware
  lib->>mfc: GET /components with x-user-token
  mfc-->>lib: header, footer, meta
  lib->>lib: set res.locals.feComponents and merge CSP
  dps->>lib: retrieveCaseLoadData
  lib->>lib: reuse sharedData caseloads
  dps->>prison: roll count summary
  dps->>cf: outage banner and What's New (cached)
  dps-->>b: HTML
  b->>mfc: load component CSS and JS
```

Walkthrough: the library puts the components in `res.locals.feComponents`; the browser fetches the CSS/JS directly from the components origin, which is why the library merges the CSP. DPS itself skips the roll summary for caseloads `CADM_I`, `ZZGHI` or none. Whether DPS uses `retrieveCaseLoadData` as drawn is not determined from the sources: DPS has its own `retrieveCaseLoadData` step in its pipeline, named the same as the library's export, which suggests it does.

## 2. How the components service resolves a user

```mermaid
sequenceDiagram
  participant lib as connect-dps-components
  participant mfc as components service
  participant redis as Redis
  participant up as Manage Users, Prison, Prison Register, Locations, Allocations APIs
  lib->>mfc: GET /components
  mfc->>mfc: verify JWT via HMPPS Auth JWKS
  mfc->>redis: get username_meta_data
  alt cache miss or changed caseload/roles
    mfc->>up: caseloads, active caseload, prisons, locations, job classifications
    mfc->>redis: store meta data
  end
  mfc-->>lib: header, footer, meta
```

Only `authSource === 'nomis'` users get this lookup; others get empty `meta`. Detail in [components › User access](../hmpps-micro-frontend-components/components/user-access.md).

## 3. Components service unavailable

`ComponentsService` catches any failure and renders local fallback header/footer from Nunjucks templates shipped in the library, leaving `cssIncludes`/`jsIncludes` empty; `sharedData` is not set and CSP is not updated, so caseload/allocation middleware then call Prison API / Allocations API directly. See [connect › Flows](../hmpps-connect-dps-components/flows.md). DPS separately falls back to `server/utils/defaultServices` and an outage flag when the component data is missing ([DPS › Architecture](../hmpps-digital-prison-services/architecture.md)).

## 4. Prisoner permission check in a host app

```mermaid
sequenceDiagram
  participant b as Browser
  participant app as Host app
  participant perms as hmpps-prison-permissions-lib
  participant ps as Prisoner Search API
  b->>app: request for a prisoner page
  app->>perms: prisonerPermissionsGuard
  perms->>ps: GET /prisoner/prisonerNumber with system token
  ps-->>perms: prisoner
  perms->>perms: compute permissions from roles, caseloads, location
  alt required permission missing
    perms-->>b: 403 PrisonerPermissionError
  else granted
    perms->>app: res.locals.prisonerPermissions
  end
```

The host must already have `res.locals.user` populated with roles and caseloads. No part of this system is documented as running this flow; it applies to the library's consumers ([permissions-lib › Flows](../hmpps-prison-permissions-lib/flows.md)).
