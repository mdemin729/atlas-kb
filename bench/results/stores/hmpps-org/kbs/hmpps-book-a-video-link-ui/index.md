---
title: hmpps-book-a-video-link-ui
summary: Express/Nunjucks web front end where court and probation users book and manage video link hearings with prisoners, backed by the Book A Video Link API.
order: 0
sources:
  - README.md
  - package.json
  - server/app.ts
---

# hmpps-book-a-video-link-ui

This is the HMPPS (Ministry of Justice) front end for the Book a Video Link service. Court and probation users search for a prisoner, check room availability, and create, request, amend or cancel video link hearings or probation meetings. Admin users configure prisons, rooms and room schedules and download CSV extracts, and everyone can list, print and view bookings.

The app is stateless apart from its session: all domain data is held by the Book A Video Link API. Prisoner data comes from the Prisoner Offender Search API, identity and roles from HMPPS Auth and Manage Users API. It is deployed to Cloud Platform via Helm (dev, preprod, prod) from a GitHub Actions pipeline.

Technologies: TypeScript, Node 24, Express 5, Nunjucks, GOV.UK Frontend / MoJ Frontend, passport-oauth2, Redis sessions, superagent, class-validator, esbuild, Jest, Playwright, WireMock, Application Insights.

```mermaid
flowchart LR
  users["Court, probation, admin users"] --> ui["hmpps-book-a-video-link-ui"]
  ui --> bavl["Book A Video Link API"]
  ui --> pos["Prisoner Offender Search API"]
  ui --> auth["HMPPS Auth / Manage Users API"]
  ui --> redis[("Redis")]
  ui --> sqs["Audit SQS"]
```

## Pages

- [Architecture](architecture.md): context, middleware pipeline, layers, design decisions, directory map.
- [Interfaces](interfaces.md): routes served, downstream APIs, Redis, SQS and config consumed.
- [Journeys and handlers](components/journeys.md): court/probation booking, search, view bookings, admin and preferences.
- [Runtime flows](flows.md): sign-in, authenticated API calls, court booking creation.
- [Development and deployment](development.md): commands, env vars, feature toggles, CI/CD, Helm.
- [Glossary](glossary.md): domain terms and role names.
