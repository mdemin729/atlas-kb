---
title: Runtime flows
summary: Sequence diagrams for sign-in, homepage rendering and diet report PDF printing.
order: 40
sources:
  - server/middleware/setUpAuthentication.ts
  - server/controllers/homepageController.ts
  - server/controllers/dietaryRequirementsController.ts
---
# Runtime flows

## Sign-in

```mermaid
sequenceDiagram
  participant b as Browser
  participant app as DPS app
  participant auth as HMPPS Auth
  participant tv as Token verification API
  b->>app: GET /
  app->>b: redirect /sign-in (returnTo saved in session)
  b->>auth: oauth/authorize
  auth->>b: redirect /sign-in/callback
  b->>app: GET /sign-in/callback
  app->>auth: oauth/token
  app->>b: redirect to returnTo
  b->>app: next request
  app->>tv: verifyToken
```

Passport `oauth2` strategy with `state: true` (`server/middleware/setUpAuthentication.ts`). If state is missing on callback it redirects to `/` to retry. Every request then needs a verified token; the token must carry `ROLE_PRISON` (`authorisationMiddleware`). Token verification is enabled only when `TOKEN_VERIFICATION_ENABLED=true` (set in Helm values).

## Homepage

```mermaid
sequenceDiagram
  participant b as Browser
  participant app as DPS app
  participant fe as Component API
  participant prison as Prison API
  participant cf as Contentful
  b->>app: GET /
  app->>fe: header, footer, shared services
  app->>prison: caseload data
  par
    app->>cf: outage banner (cached)
    app->>cf: latest 3 What's New (cached)
    app->>prison: roll count summary
  end
  app->>b: rendered pages/index
```

The roll summary is skipped for caseloads `CADM_I`, `ZZGHI` or none.

## Diet report PDF

```mermaid
sequenceDiagram
  participant b as Browser
  participant app as DPS app
  participant hm as Health and Medication API
  participant g as Gotenberg
  participant sqs as Audit SQS
  b->>app: GET /dietary-requirements/print-all
  app->>hm: prisons prisonId and filters
  app->>sqs: PRINT_DIET_REPORT
  app->>g: forms/chromium/convert/html
  g->>app: PDF bytes
  app->>b: PDF
```
