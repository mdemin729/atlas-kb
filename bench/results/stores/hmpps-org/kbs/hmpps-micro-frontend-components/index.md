---
title: hmpps-micro-frontend-components
summary: Express service that renders the shared HMPPS/DPS header and footer as HTML plus user metadata for other HMPPS web apps to embed.
order: 0
sources:
  - README.md
  - package.json
  - server/app.ts
---

# hmpps-micro-frontend-components

This repository is a Node/Express service that provides reusable front-end components, currently the **header** and **footer**, for HMPPS applications. A consuming app calls `GET /components` with the user's token in `x-user-token` and receives JSON containing stringified HTML, CSS/JS URLs, and a `meta` block (caseloads, accessible services, allocation responsibilities, CSP directives).

For prison (NOMIS) users it works out the caseloads, active caseload and which Digital Prison Services links to show, by combining token roles, Manage Users, Prison, Allocations, Locations and Prison Register APIs with Redis caching. A Kubernetes cronjob from the same image keeps a cache of which prisons each service is active in. A `/develop` path previews components in a browser.

Technologies: TypeScript, Express 5, Nunjucks, GOV.UK/MoJ frontend, esbuild, Redis, Contentful (GraphQL), Jest, Cypress, Helm on Kubernetes.

```mermaid
flowchart LR
  apps["HMPPS web apps"] -->|"GET /components"| svc["hmpps-micro-frontend-components"]
  svc --> auth["HMPPS Auth"]
  svc --> apis["Manage Users, Prison, Allocations, Locations, Prison Register APIs"]
  svc --> cf["Contentful"]
  svc <--> redis[("Redis")]
  cron["services cronjob"] -->|"GET /info"| other["HMPPS services"]
  cron --> redis
```

## Pages

- [Architecture](architecture.md): context, containers, components, design decisions, directory layout.
- [Interfaces](interfaces.md): endpoints provided and APIs, datastores and packages consumed.
- [Component API](components/component-api.md): endpoints, auth, response shape, CSP and footer/header behaviour.
- [User access and services](components/user-access.md): caseload/service resolution, caching, and the active-agency cronjob.
- [Development and deployment](development.md): commands, CI pipeline, configuration, Helm.
