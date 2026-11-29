---
title: Runtime flows
summary: Sequence diagrams for a page request with components, the fallback path, and caseload/allocation middleware caching.
order: 40
sources:
  - src/componentsService.ts
  - src/caseLoadService.ts
  - src/allocationService.ts
---

# Runtime flows

## Page request with components

```mermaid
sequenceDiagram
  participant b as Browser
  participant app as Host app
  participant lib as getFrontendComponents
  participant api as Component API
  b->>app: GET page
  app->>lib: middleware (after helmet)
  lib->>api: GET /components with x-user-token
  api-->>lib: header, footer, meta
  lib->>lib: set res.locals.feComponents and merge CSP
  lib->>app: next()
  app-->>b: HTML with header, footer and script/link tags
  b->>api: fetch component JS and CSS (allowed by CSP)
```

## Fallback path

```mermaid
sequenceDiagram
  participant app as Host app
  participant lib as ComponentsService
  participant api as Component API
  app->>lib: request
  alt no res.locals.user or useFallbacksByDefault
    lib->>lib: render fallback header and footer
  else API call
    lib->>api: GET /components
    api-->>lib: error or timeout
    lib->>lib: log error and render fallbacks
  end
  lib->>app: next() with empty cssIncludes and jsIncludes
```

Note that on the failure path `sharedData` is not set and the CSP is not updated.

## Caseload and allocation population

```mermaid
sequenceDiagram
  participant lib as retrieveCaseLoadData
  participant alloc as retrieveAllocationJobResponsibilities
  participant sess as req.session
  participant prison as Prison API
  participant allocApi as Allocations API
  lib->>sess: copy sharedData caseloads if present
  alt session empty
    lib->>prison: GET /api/users/me/caseLoads
    prison-->>lib: caseloads
    lib->>sess: store
  end
  lib->>lib: populate res.locals.user caseload fields
  alloc->>sess: copy sharedData job responsibilities if present
  alt session empty
    alloc->>allocApi: GET /prisons/id/staff/userId/job-classifications
    allocApi-->>alloc: policies
    alloc->>sess: store
  end
  alloc->>alloc: populate res.locals.user.allocationJobResponsibilities
```
