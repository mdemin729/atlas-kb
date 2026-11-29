---
title: hmpps-prison-roll-count
summary: Server-rendered Node/Express web app that shows prison staff the live establishment roll count and prisoner movements, composed from Prison API, Locations Inside Prison API and Prisoner Search.
order: 0
sources:
  - README.md
  - package.json
  - server/app.ts
---

# hmpps-prison-roll-count

This repository is the HMPPS "Prison Roll Count" service, part of Digital Prison Services. Prison staff with `ROLE_PRISON` sign in through HMPPS Auth and see, for their active caseload, how many prisoners are in the establishment (by wing, landing and cell) and the day's movements: arrivals, departures, en route, in reception, no cell allocated, currently out and overnights.

It stores nothing itself. Each request calls Prison API, Locations Inside Prison API and Prisoner Search API with a per-user system token, joins the results in memory, and renders GOV.UK-styled Nunjucks pages. The README is still the generic TypeScript template text.

Technologies: TypeScript, Node, Express 5, Nunjucks, govuk-frontend, passport OAuth2, Redis sessions, esbuild, Jest, Cypress/wiremock, Helm on Cloud Platform.

```mermaid
flowchart LR
  staff["Prison staff"] --> app["hmpps-prison-roll-count"]
  app --> auth["HMPPS Auth"]
  app --> apis["Prison API, Locations Inside Prison API, Prisoner Search API"]
  app --> fec["Frontend Components API"]
  app --> redis["Redis"]
  app --> audit["Audit SQS"]
```

## Pages

- [Architecture](architecture.md): context, request pipeline, layers, design decisions and directory map.
- [Interfaces](interfaces.md): pages served and every upstream API, queue, cache and package consumed.
- [Roll count pages](components/roll-count-pages.md): controller and services behind each page, filters, sorting, arrival-type inference.
- [Auth and middleware](components/auth-and-middleware.md): sign-in, roles, system tokens, caseload, audit, health.
- [Runtime flows](flows.md): sequence diagrams for sign-in, roll overview and In Today.
- [Development and deployment](development.md): commands, tests, CI pipeline, Helm and configuration.
- [Glossary](glossary.md): domain terms and movement codes.
