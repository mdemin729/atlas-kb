---
title: hmpps-change-someones-cell
summary: Server-rendered Node/Express web UI used by prison staff to move prisoners between cells or into reception, delegating moves to hmpps-change-someones-cell-api.
order: 0
sources:
  - package.json
  - README.md
  - server/app.ts
---

# hmpps-change-someones-cell

This is the HMPPS "Change someone's cell" service: a TypeScript/Express 4 application rendering Nunjucks and GOV.UK Frontend pages. Prison staff with `ROLE_CELL_MOVE` find a prisoner or residential location, pick a cell, review risks (non-associations, cell sharing risk assessment, alerts), and confirm a move with a reason and comment. It also supports reception moves and C-SWAP (move out to free a cell), and shows recent cell moves.

It holds no business data. The move itself is performed by `hmpps-change-someones-cell-api`; the UI reads from locations-inside-prison-api, prisoner-search, prison-api, alerts-api, non-associations-api and others. Redis stores sessions and cached client-credentials tokens, which carry the user's username so downstream audit is attributed correctly. Telemetry goes to Application Insights, Prometheus and Google Analytics, and page views to the HMPPS audit SQS queue.

Technologies: Node 24, TypeScript, Express, Nunjucks, passport OAuth2 (HMPPS Auth), Redis, Jest, Cypress, Helm on Kubernetes, GitHub Actions.

```mermaid
flowchart LR
  staff["Prison staff"] --> ui["hmpps-change-someones-cell"]
  ui --> cellApi["hmpps-change-someones-cell-api"]
  ui --> data["locations, prisoner-search, prison-api, alerts, non-associations"]
  ui --> auth["HMPPS Auth, manage-users-api"]
  ui --> redis[("Redis")]
  ui --> audit["Audit SQS"]
```

## Pages

- [Architecture](architecture.md): context, layers, middleware order, design decisions, directory layout.
- [Interfaces](interfaces.md): operational endpoints provided and every upstream API, queue, datastore and secret consumed.
- [Downstream API clients](components/api-clients.md): REST client structure, token caching, timeouts, client to service mapping.
- [Runtime flows](flows.md): authentication/token flow, cell move, C-SWAP and reception move sequences.
- [Development and deployment](development.md): commands, configuration, CI pipeline, Helm deployment.
- [Glossary](glossary.md): domain terms such as C-SWAP, CSRA, P-Nomis, location key.
