---
title: hmpps-departments-ui
summary: Express 5 and TypeScript server-rendered HMPPS web app, built from the HMPPS TypeScript template, with HMPPS Auth sign-in, Redis sessions and an example API call.
order: 0
sources:
  - README.md
  - package.json
  - server/app.ts
---

# hmpps-departments-ui

This repository is a Ministry of Justice HMPPS web UI. It was created from the HMPPS TypeScript template (the README still says "Template github repo used for new Typescript based projects"). It currently contains only template functionality. That is a home page that shows the time fetched from an example API, plus an example audited search route. Real departmental features are not determined from the repository.

Users sign in through HMPPS Auth (OAuth2 authorization code). Access tokens are checked against the Token Verification API. Sessions live in Redis when it is enabled. The app is built with esbuild and packaged as the `ghcr.io/ministryofjustice/hmpps-departments-ui` image. It is deployed with Helm to the Cloud Platform (dev is auto-deployed, and preprod and prod are configured but commented out of the pipeline).

Main technologies: Node 24, Express 5, Nunjucks, GOV.UK Frontend, passport-oauth2, Redis, Jest and Playwright, esbuild, Helm.

```mermaid
flowchart LR
  user["Staff user"] --> app["hmpps-departments-ui"]
  app --> auth["hmpps-auth"]
  app --> tv["token-verification-api"]
  app --> api["Example API (template-kotlin)"]
  app --> redis["Redis"]
  app -.-> sqs["Audit SQS (disabled)"]
```

## Pages

- [Architecture](architecture.md): context, middleware pipeline, design decisions and directory layout.
- [Interfaces](interfaces.md): routes provided, and the services, Redis, SQS, packages, secrets and config consumed.
- [Runtime flows](flows.md): sign-in, home page and audited search sequences.
- [Development and deployment](development.md): commands, local docker-compose, CI pipeline and environments.
