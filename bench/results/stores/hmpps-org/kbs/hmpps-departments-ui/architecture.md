---
title: Architecture
summary: Context, module structure, middleware pipeline, design decisions and directory layout of the hmpps-departments-ui Express/TypeScript web app.
order: 10
sources:
  - server/app.ts
  - server/index.ts
  - server/config.ts
  - server/data/index.ts
  - server/services/index.ts
  - server/routes/index.ts
  - helm_deploy/hmpps-departments-ui/values.yaml
---

# Architecture

`hmpps-departments-ui` is a server-rendered Node.js web application (Express 5, Nunjucks, GOV.UK Frontend). The README describes it as the HMPPS TypeScript template project. The only business logic is an example page and an example audited route, so it is a scaffold for a "departments" UI. Real department features are not determined from the repository.

## Context

```mermaid
flowchart LR
  user["Staff user (browser)"]
  app["hmpps-departments-ui<br/>Express app, port 3000"]
  auth["HMPPS Auth<br/>OAuth2 sign-in"]
  tv["Token Verification API"]
  example["Example API<br/>template-kotlin"]
  redis["Redis / Elasticache<br/>sessions and token cache"]
  sqs["Audit SQS queue"]
  ai["Azure Application Insights"]
  user --> app
  app -->|"auth code flow"| auth
  app -->|"verify token"| tv
  app -->|"GET /example/time"| example
  app --> redis
  app -->|"audit events (disabled by default)"| sqs
  app --> ai
```

## Containers and components

There is one deployable unit, a container image `ghcr.io/ministryofjustice/hmpps-departments-ui`, deployed with Helm. Inside it:

| Layer | Files | Role |
|---|---|---|
| Entry | `server/index.ts`, `server/app.ts` | Builds services, then the Express app with `createApp(services)` |
| Middleware | `server/middleware/*` | Health, security, session, auth, authorisation, CSRF, current user |
| Routes | `server/routes/index.ts` | `GET /` and `POST /perform-search` |
| Services | `server/services/*` | `ExampleService` and the audit service from `@ministryofjustice/hmpps-audit-client` |
| Data | `server/data/*` | `ExampleApiClient`, the `AuthenticationClient` and the Redis client |
| Views | `server/views/**`, `server/utils/nunjucksSetup.ts` | Nunjucks templates |
| Assets | `assets/`, `esbuild/` | SCSS and TS bundled by esbuild |

### Middleware order (`server/app.ts`)

1. `setUpHealthChecks`, which serves `/health`, `/info` and `/ping` before any auth.
2. `setUpWebSecurity` (helmet).
3. `setUpWebSession`, which uses a Redis store when `REDIS_ENABLED=true` and a memory store otherwise. It also sets the `X-Request-Id` header and `req.id`.
4. `setUpWebRequestParsing` and `setUpStaticResources`.
5. `nunjucksSetup`.
6. `setUpAuthentication`: passport OAuth2 plus token verification.
7. `authorisationMiddleware()`, which is called with no roles, so any signed-in user passes.
8. `setUpCsrf` and `setUpCurrentUser`.
9. `telemetryMiddleware.addUserMetadataToTelemetry()` from `@ministryofjustice/hmpps-azure-telemetry`.
10. Routes, then a 404 handler, then `errorHandler`.

See [Authentication flow](flows.md) for the sign-in sequence.

## Design decisions

- **Dependency wiring by factory.** `dataAccess()` and `services()` build the object graph once. `Services` is a `ReturnType` type that is passed to routes and middleware. This makes tests easy to set up (`server/routes/testutils/appSetup.ts`).
- **Redis is optional.** `config.redis.enabled` selects `RedisTokenStore` or `InMemoryTokenStore`, and `RedisStore` or `MemoryStore`. Production values set `REDIS_ENABLED: 'true'`, because the deployment runs several replicas.
- **Fail fast in production.** `get(name, fallback, { requireInProduction })` in `server/config.ts` throws when a required variable is missing and `NODE_ENV=production`.
- **Health is derived from config.** `setUpHealthChecks` creates one health component for every entry in `config.apis` (`hmppsAuth`, `tokenVerification`, `exampleApi`), so a new API config entry is health-checked automatically.
- **Two OAuth clients.** One is for the user auth-code flow and one is for client-credentials system tokens (see [Interfaces](interfaces.md)).

## Directory layout

| Path | Purpose |
|---|---|
| `server/` | Application code |
| `assets/` | Source SCSS, JS and images |
| `esbuild/` | Build scripts that produce `dist/` |
| `integration_tests/` | Playwright specs, page objects and wiremock stubs |
| `helm_deploy/` | Helm chart values for dev, preprod and prod |
| `.github/workflows/` | CI/CD and security scans |

See [Development](development.md) for build and deploy details.
