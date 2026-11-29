---
title: Architecture
summary: Structure of the hmpps-connect-dps-components library - context, modules, design decisions (fallbacks, CSP merging, session caching) and directory layout.
order: 10
sources:
  - src/index.ts
  - src/componentsService.ts
  - src/caseLoadService.ts
  - src/allocationService.ts
  - src/utils/updateCsp.ts
  - src/utils/fallbacks.ts
  - rollup.config.ts
  - package.json
---

# Architecture

`@ministryofjustice/hmpps-connect-dps-components` is an npm library, not a deployable service. It is installed into Express/Nunjucks DPS web apps (those based on `hmpps-template-typescript`). It runs inside the host app's process and fetches the shared DPS header and footer from the micro frontend components service.

## Context view

```mermaid
flowchart LR
  user["Browser user"]
  subgraph host["Host DPS web app (Express + Nunjucks)"]
    lib["hmpps-connect-dps-components"]
  end
  compApi["Component API<br/>(hmpps-micro-frontend-components)"]
  prisonApi["Prison API"]
  allocApi["Allocations API"]
  auth["HMPPS Auth<br/>(AuthenticationClient)"]
  user -->|"page request"| host
  lib -->|"GET /components"| compApi
  lib -->|"GET /api/users/me/caseLoads"| prisonApi
  lib -->|"GET job-classifications"| allocApi
  lib -.->|"system token"| auth
  user -->|"loads CSS/JS from"| compApi
```

The browser loads the component CSS/JS directly from the components service origin, which is why the library edits the response `Content-Security-Policy`.

## Modules

```mermaid
flowchart TD
  index["src/index.ts (public exports)"]
  mw["src/middleware/*<br/>thin factory functions"]
  cs["ComponentsService"]
  cls["CaseLoadService"]
  als["AllocationService"]
  clients["src/data/*ApiClient<br/>(RestClient subclasses)"]
  utils["src/utils: fallbacks, updateCsp, utils"]
  tpl["src/assets/dpsComponents/*.njk + scss"]
  index --> mw
  index --> cs
  index --> cls
  index --> als
  mw --> cs
  mw --> cls
  mw --> als
  cs --> clients
  cls --> clients
  als --> clients
  cs --> utils
  utils --> tpl
```

See [Components](components/middleware-and-services.md) for per-module behaviour and [Fallbacks and CSP](components/fallbacks-and-csp.md).

## Key design decisions

- **Never block the page on the components service.** `ComponentsService.getFrontendComponents` catches every failure and renders locally built fallback header/footer from Nunjucks templates (`src/componentsService.ts:122`). The page always renders.
- **Fallbacks are shipped as templates.** `src/assets/dpsComponents/*.njk` and SCSS are copied to `dist/assets` by `npm run copy:assets`; the host adds that directory to its Nunjucks search path.
- **Shared data doubles as a cache source.** The components service already knows caseloads and allocation job responsibilities, so `retrieveCaseLoadData` and `retrieveAllocationJobResponsibilities` reuse `res.locals.feComponents.sharedData`, store results in `req.session`, and call Prison/Allocations API only when the session is empty.
- **CSP is merged, not replaced.** `updateCsp` parses the existing header (default `default-src 'self'`), appends directives from the service (or a fallback of the components URL for script/style/img/font-src). It must run after helmet.
- **Library version is sent to the service.** Rollup replaces the identifier `DPS_COMPONENTS_VERSION` with `package.json` version, sent as the `library` query param (`src/data/componentApi/componentApiClient.ts:23`).
- **Peer dependency on `govuk-frontend`** (`>=6.2`); `nunjucks`, `superagent`, `@ministryofjustice/hmpps-rest-client` are runtime dependencies and kept external in the bundle.
- **Prison users only** get caseload/allocation handling: `isPrisonUser` checks `authSource === 'nomis'` (`src/utils/utils.ts:13`).

## Directory layout

| Path | Purpose |
|---|---|
| `src/index.ts` | Public exports: three middleware factories and three services |
| `src/middleware/` | Factory functions wrapping the services |
| `src/data/` | REST clients for Component, Prison and Allocations APIs |
| `src/utils/` | Fallback rendering, CSP merge, helpers, test mocks |
| `src/types/` | Shared TypeScript types (user, caseload, shared data, CSP) |
| `src/@types/` | Express `Locals`, `Request.session` and `SessionData` augmentation |
| `src/assets/` | Fallback Nunjucks templates and SCSS |
| `scripts/` | `install.ts` (npm bin) and `patch.diff` applied to the template app |
| `preview/` | Local preview server for the components (`npm start`) |
| `.github/workflows/` | CI, publish, CodeQL, dependency audit |
