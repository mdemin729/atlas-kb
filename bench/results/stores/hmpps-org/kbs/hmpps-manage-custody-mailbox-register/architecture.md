---
title: Architecture
summary: Context, module structure, design decisions and directory layout of the Express/Nunjucks admin UI that fronts the HMPPS mailbox register API.
order: 10
sources:
  - server/app.ts
  - server/routes/index.ts
  - server/data/index.ts
  - server/services/index.ts
  - server/config.ts
  - helm_deploy/hmpps-manage-custody-mailbox-register/values.yaml
---
# Architecture

## Context

The repository is a server-rendered web UI (Node 24, Express 5, Nunjucks, GOV.UK Frontend). It holds **no database of its own**: all mailbox data lives behind a separate backend, the mailbox register API (`MAILBOX_REGISTER_API_URL`, prod host `manage-custody-mailbox-register-api.hmpps.service.justice.gov.uk`, see `helm_deploy/values-prod.yaml`). The UI lets authorised staff list, create, edit and delete three kinds of functional mailbox record.

```mermaid
flowchart LR
  user["Staff user (browser)"]
  subgraph ui["hmpps-manage-custody-mailbox-register"]
    app["Express app (dist/server.js)"]
  end
  auth["HMPPS Auth (OAuth2)"]
  tv["Token Verification API"]
  api["Mailbox Register API"]
  redis["Redis / Elasticache"]
  sqs["Audit SQS queue"]
  ai["Azure Application Insights"]
  user -->|"HTTPS"| app
  app -->|"auth code + client credentials"| auth
  app -->|"verify token"| tv
  app -->|"REST with user token"| api
  app -->|"sessions, token cache"| redis
  app -.->|"audit events (disabled in prod)"| sqs
  app -->|"telemetry"| ai
```

## Components

```mermaid
flowchart TD
  server["server/index.ts"] --> createApp["server/app.ts createApp"]
  createApp --> mw["middleware/*"]
  createApp --> routes["routes/index.ts"]
  routes --> ctrl["controllers: home, LDU, OMU, probationTeams"]
  ctrl --> svc["MailboxRegisterService"]
  svc --> client["MailboxRegisterApiClient"]
  client --> api["Mailbox Register API"]
  mw --> authc["AuthenticationClient (hmpps-auth-clients)"]
```

- **Middleware chain** (`server/app.ts`): method-override, health checks, web security (helmet), session, request parsing, static resources, Nunjucks, authentication, authorisation, CSRF, current user, client-token population, flash validation errors, routes, 404, error handler. See [Authentication and authorisation](components/auth-and-access.md).
- **Routes/controllers** (`server/routes/`): one folder per mailbox type. See [Mailbox management](components/mailbox-management.md).
- **Services** (`server/services/index.ts`): `MailboxRegisterService` is a thin pass-through to `MailboxRegisterApiClient`; `AuditService` wraps `HmppsAuditClient`.
- **Data** (`server/data/index.ts`): `dataAccess()` builds the auth client (Redis token store when `config.redis.enabled`, else in-memory), the per-request API client builder and the audit client.

## Design decisions

- **UI-only, API-backed.** Validation of form shape happens in the UI (`express-validator`), business rules (e.g. refusing deletion of in-use LDUs) are enforced by the API; the LDU delete handler surfaces a 400 as a flash error (`server/routes/localDeliveryUnitMailboxes/controller.ts:81`).
- **Per-request client token.** `populateClientToken` obtains a client-credentials token *for the signed-in username* (`hmppsAuthClient.getToken(username)`), and the API client calls with `asUser(token)`, so the API can audit on behalf of the user.
- **Role gating in two layers.** Authentication/authorisation middleware globally, then `roleCheckMiddleware` per route.
- **Redis optional locally.** Sessions and token cache use Redis only when `REDIS_ENABLED=true` (set in the Helm chart) so multiple pods share sessions.
- **Config fails fast in production.** `get(..., requiredInProduction)` in `server/config.ts` throws on missing env vars.
- **Standard HMPPS template.** Built from the HMPPS TypeScript template: esbuild bundling, shared GitHub Actions, `generic-service` Helm chart.

## Directory layout

| Path | Purpose |
|---|---|
| `server/` | Application code (app, config, routes, services, data, middleware, views) |
| `server/views/` | Nunjucks templates (`pages/lduMailboxes`, `omuMailboxes`, `probationTeams`, partials, macros) |
| `server/@types/` | API types derived from the API's OpenAPI import (`mailboxRegisterApiImport`) |
| `assets/` | SCSS, JS and images bundled by esbuild |
| `esbuild/` | Build scripts |
| `integration_tests/` | Cypress specs, page objects and wiremock stubs |
| `helm_deploy/` | Helm chart values per environment |
| `.github/workflows/` | CI/CD and security scans |
