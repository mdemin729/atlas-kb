---
title: hmpps-template-typescript
summary: Template Express 5 / TypeScript web app for HMPPS services, with HMPPS Auth sign-in, Redis sessions, audit, GOV.UK frontend, Helm deployment and CI.
order: 0
sources:
  - README.md
  - package.json
---

# hmpps-template-typescript

A GitHub template repository that new HMPPS (Ministry of Justice) TypeScript web services start from. It is a runnable, deployable reference application: users sign in through HMPPS Auth (OAuth2 authorization code), the server calls a downstream REST API with client-credentials tokens, and pages are rendered server-side with Nunjucks and the GOV.UK Design System. New services are normally generated automatically from it; teams later merge upstream changes via a `template` git remote (README).

It bundles the conventions HMPPS teams share: session storage in Redis/ElastiCache, token verification, audit events to SQS, health/info/ping endpoints, Application Insights telemetry, a Helm chart on Cloud Platform, a reusable GitHub Actions pipeline, Jest unit tests and Playwright integration tests against WireMock.

Main technologies: Node 26, TypeScript, Express 5, Passport (OAuth2), Nunjucks, govuk-frontend, esbuild, Jest, Playwright, Helm, Docker.

```mermaid
flowchart LR
  user["Browser user"] --> app["hmpps-template-typescript"]
  app --> auth["HMPPS Auth"]
  app --> tv["Token Verification API"]
  app --> api["Example API (hmpps-template-kotlin)"]
  app --> redis[("Redis")]
  app --> sqs["Audit SQS"]
```

## Pages

- [Architecture](architecture.md): context, component layers, middleware order, design decisions, directory map.
- [Interfaces](interfaces.md): endpoints provided and services, stores, queues and packages consumed.
- [Web middleware and authentication](components/web-middleware.md): sign-in flow, sessions, CSRF, CSP, roles, health checks.
- [Runtime flows](flows.md): sequence diagrams for sign-in and the audited home page request.
- [Development, testing and deployment](development.md): scripts, local run, tests, config variables, CI and Helm.
