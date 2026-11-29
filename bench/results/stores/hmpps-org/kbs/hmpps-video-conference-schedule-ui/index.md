---
title: hmpps-video-conference-schedule-ui
summary: Express/Nunjucks web UI that lets prison staff view the daily video-conference schedule and room availability by aggregating HMPPS APIs.
order: 0
sources:
  - README.md
  - package.json
  - server/app.ts
---
# hmpps-video-conference-schedule-ui

A server-rendered front end for HMPPS prison staff. It shows, for the user's active prison, the schedule of video-link appointments on a given day (court hearings, probation meetings, legal, parole, official visits and more), with filters, a CSV download, printable movement slips and a cancelled-appointments view. A second journey, `/room-availability`, shows free and booked video rooms in daily, weekly or timeline form depending on feature toggles.

The app owns no database. It merges data from Activities And Appointments, Book A Video Link, Official Visits, Prisoner Search, Locations Inside Prison and Manage Users APIs, authenticates users with HMPPS Auth (OAuth2, role `ROLE_PRISON`), and keeps sessions in Redis. It is deployed to the MoJ Cloud Platform via Helm.

Technologies: Node 24, TypeScript, Express 5, Nunjucks, GOV.UK/MoJ frontend, esbuild, Jest, Playwright/Wiremock, Redis, Application Insights.

```mermaid
flowchart LR
  staff["Prison staff"] --> ui["Video conference schedule UI"]
  ui --> auth["HMPPS Auth"]
  ui --> bvls["Book A Video Link API"]
  ui --> aaa["Activities And Appointments API"]
  ui --> others["Other HMPPS APIs"]
  ui --> redis[("Redis")]
```

## Pages

- [Architecture](architecture.md): context, modules, design decisions, directory map.
- [Interfaces](interfaces.md): routes served and upstream services, stores and packages consumed.
- [Daily schedule component](components/daily-schedule.md): schedule merging, filters, CSV and movement slips.
- [Room availability component](components/room-availability.md): availability checker variants and slot computation.
- [Runtime flows](flows.md): sign-in and daily schedule sequence diagrams.
- [Development and deployment](development.md): commands, configuration, CI/CD, Helm.
- [Glossary](glossary.md): domain terms and codes.
