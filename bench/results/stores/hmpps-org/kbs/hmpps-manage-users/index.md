---
title: hmpps-manage-users
summary: Server-rendered Express/Nunjucks admin UI for managing HMPPS Auth accounts (DPS prison staff, external users, groups, roles, email domains, allow list, bulk role jobs) via hmpps-manage-users-api.
order: 0
sources:
  - README.md
  - package.json
  - server/app.ts
  - server/routes/index.ts
  - server/config.ts
  - helm_deploy/hmpps-manage-users/values.yaml
---

# hmpps-manage-users

`hmpps-manage-users` ("Manage HMPPS Auth Accounts") is the web application that HMPPS administrators use to look after the user accounts that sign in through HMPPS Auth. The repository is `ministryofjustice/hmpps-manage-users`, and the app is deployed at `manage-users.hmpps.service.justice.gov.uk`. With it, administrators can:

- search, create and manage **DPS/NOMIS prison staff** accounts: roles, caseloads, email, enable/disable and linked admin accounts;
- manage **external users** (people with no NOMIS or nDelius account) and the **groups** that scope who may administer them;
- maintain the **role catalogue** and the **email domains** allowed for external users;
- manage the **allow list** for non-production environments;
- download **CRS group** member lists;
- submit and track **bulk role addition** jobs from a CSV of user ids.

The app is a thin presentation layer. It has no database. Every read and write goes to `hmpps-manage-users-api`, carrying the signed-in administrator's own OAuth token. The app does handle sign-in (passport OAuth2 against HMPPS Auth, plus token-verification-api), checks roles for each route, validates forms using flash messages, generates CSV downloads, and records audit events on an SQS queue. Sessions are stored in Redis in deployed environments.

**Main technologies:**

| Area | Technologies |
|---|---|
| Runtime | Node 26, TypeScript, Express 5 |
| Pages | Nunjucks with GOV.UK Frontend and MoJ Frontend |
| Auth and security | passport-oauth2, csrf-sync, helmet |
| HMPPS libraries | `@ministryofjustice/hmpps-rest-client`, `hmpps-auth-clients`, `hmpps-audit-client`, `hmpps-monitoring`, `hmpps-azure-telemetry` |
| Build and tests | esbuild, Jest, Playwright with WireMock |
| Deployment | Docker image on ghcr.io, Helm (`generic-service`) on the MoJ Cloud Platform, GitHub Actions |

## Context

```mermaid
flowchart LR
  admin["Administrators<br/>LSA, central admin,<br/>group manager, roles admin"]
  app["hmpps-manage-users<br/>Express UI"]
  auth["HMPPS Auth"]
  tv["token-verification-api"]
  api["hmpps-manage-users-api"]
  redis[("Redis")]
  audit["Audit SQS queue"]
  admin -->|"browser"| app
  app -->|"OAuth2 sign-in"| auth
  app -->|"verify token"| tv
  app -->|"REST, user token"| api
  app -->|"sessions"| redis
  app -->|"audit events"| audit
```

## Pages

- [Architecture](architecture.md): C4-style view of hmpps-manage-users, a server-rendered Express UI that fronts hmpps-manage-users-api, with HMPPS Auth sign-in, Redis sessions and SQS auditing.
- [Interfaces](interfaces.md): Everything crossing the boundary: browser routes and health endpoints, plus the hmpps-manage-users-api, HMPPS Auth, token verification, Redis and audit SQS calls.
- [Request pipeline](components/request-pipeline.md): Order and behaviour of the global Express middleware: health, helmet CSP, Redis session, OAuth2 sign-in, token verification, CSRF, the JWT-derived current user and error handling.
- [API client and services](components/api-client-and-services.md): How ManageUsersApiClient wraps hmpps-manage-users-api with user tokens, the domain services on top of it, the generated OpenAPI types and the audit service.
- [DPS users](components/dps-users.md): Creating, searching, downloading and managing DPS/NOMIS accounts: user types, linked accounts, roles, caseloads, email changes, restricted roles and enable/disable.
- [External users and groups](components/external-users-and-groups.md): External (non-DPS) accounts and the groups that scope them: search, create, roles, group membership, email, deactivation with a reason, and group/child-group administration.
- [Roles, email domains, allow list, CRS groups and bulk role changes](components/admin-features.md): Role catalogue, email domains, the environment allow list, CRS member downloads and the bulk role addition wizard.
- [Authorisation and roles](authorisation.md): Which HMPPS Auth roles unlock which menu tiles and routes, how authRoleGuardMiddleware checks the JWT, and the extra rules checked inside handlers.
- [Runtime flows](flows.md): Sequence diagrams for sign-in, viewing a DPS user, the validate-flash-redirect form pattern, CSV downloads with auditing, and bulk job submission.
- [Development, testing and deployment](development.md): Local run, environment variables, Jest and Playwright/WireMock tests, the esbuild build, and the GitHub Actions to Helm pipeline.
- [Glossary](glossary.md): DPS, NOMIS, LSA, caseload, external user, group manager, CRS, admin types, allow list, auth source and other terms.
