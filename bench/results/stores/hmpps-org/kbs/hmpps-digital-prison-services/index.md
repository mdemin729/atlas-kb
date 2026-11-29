---
title: hmpps-digital-prison-services
summary: Express/TypeScript web app serving the DPS homepage, prisoner search, caseload switching, diet report and Contentful-managed pages for HMPPS prison staff.
order: 0
sources:
  - README.md
  - package.json
  - server/app.ts
---
# hmpps-digital-prison-services

The Digital Prison Services (DPS) homepage for HMPPS prison staff. It replaces the homepage and search of the older `digital-prison-services` repository. After OAuth sign-in via HMPPS Auth, users get a homepage with service tiles, an establishment roll summary, a What's New feed and an outage banner. They can also search prisoners, switch caseload and view or print a dietary requirements report.

It is a server-rendered Express 5 app (Node 26, TypeScript, Nunjucks, GOV.UK Frontend) with no database. It stores sessions in Redis and calls several HMPPS APIs. Content comes from Contentful. PDFs are rendered by a Gotenberg sidecar. It is built with esbuild and deployed to Kubernetes via Helm (dev, preprod, prod) from GitHub Actions.

```mermaid
flowchart LR
  staff["Prison staff"] --> app["hmpps-digital-prison-services"]
  app --> auth["HMPPS Auth"]
  app --> apis["Prison, Prisoner Search, Health and Medication, Locations APIs"]
  app --> cf["Contentful"]
  app --> g["Gotenberg"]
  app --> r["Redis"]
```

## Pages

- [Architecture](architecture.md): context, modules, request pipeline, design decisions, directory layout.
- [Interfaces](interfaces.md): routes provided, upstream services, datastores and packages consumed.
- [Homepage, search and Contentful content](components/homepage-and-content.md): route inventory, caseloads, Contentful queries, search.
- [Dietary requirements report](components/dietary-requirements-report.md): faceted filters, audit, PDF via Gotenberg.
- [Runtime flows](flows.md): sign-in, homepage, diet report PDF sequences.
- [Development, CI and deployment](development.md): commands, pipeline, Helm, configuration.

## Directory map

`server/` app code, `assets/` browser JS and SCSS, `integration_tests/` Cypress, `helm_deploy/` charts, `architecture-decision-record/` ADRs, `readme/` extra docs.
