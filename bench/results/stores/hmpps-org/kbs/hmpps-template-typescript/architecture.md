---
title: Architecture
summary: Structure of the HMPPS TypeScript template web app - context, Express middleware pipeline, service/data layers, design decisions and directory-to-component mapping.
order: 10
sources:
  - server.ts
  - server/app.ts
  - server/index.ts
  - server/config.ts
  - server/services/index.ts
  - server/data/index.ts
  - server/middleware/setUpAuthentication.ts
  - server/middleware/setUpWebSession.ts
  - server/routes/index.ts
  - Dockerfile
---

# Architecture

`hmpps-template-typescript` is a server-rendered Express 5 web application meant to be cloned (or auto-generated) as the starting point for HMPPS (Ministry of Justice) user-facing services. It authenticates staff through HMPPS Auth (OAuth2 authorization code), calls a downstream REST API with client-credentials tokens, and renders GOV.UK Design System pages with Nunjucks.

## Context view

```mermaid
flowchart LR
  user["Staff user (browser)"]
  subgraph app_boundary["hmpps-template-typescript"]
    app["Express web app<br/>(node dist/server.js, port 3000)"]
  end
  auth["HMPPS Auth<br/>(OAuth2 / OIDC)"]
  tokenver["Token Verification API"]
  exampleApi["Example API<br/>(hmpps-template-kotlin)"]
  redis[("Redis / ElastiCache<br/>sessions + token cache")]
  sqs["Audit SQS queue<br/>(hmpps-audit)"]
  ai["Azure Application Insights"]
  user -->|"HTTPS"| app
  user -->|"redirect for sign-in"| auth
  app -->|"auth code exchange, client credentials"| auth
  app -->|"verify token"| tokenver
  app -->|"GET /example/time"| exampleApi
  app --> redis
  app -->|"audit events"| sqs
  app -->|"telemetry"| ai
```

## Container / component view

There is one deployable unit (one container image, deployed by Helm). Inside it the code is layered: bootstrap, middleware pipeline, routes, services, data access.

```mermaid
flowchart TD
  serverTs["server.ts<br/>listen + telemetry init"]
  appTs["server/app.ts<br/>createApp(services)"]
  mw["server/middleware/*<br/>health, security, session, auth, csrf, user"]
  routes["server/routes/index.ts"]
  svc["server/services<br/>ExampleService, auditService"]
  data["server/data<br/>ExampleApiClient, AuthenticationClient, redisClient"]
  views["server/views (Nunjucks)"]
  serverTs --> appTs
  appTs --> mw
  appTs --> routes
  routes --> svc
  routes --> views
  svc --> data
  mw --> data
```

Dependency wiring is manual and explicit: `server/index.ts` calls `services()` (`server/services/index.ts`), which calls `dataAccess()` (`server/data/index.ts`) and builds `AuditServiceFactory.createInstance(config.sqs.audit, logger)`. The resulting `Services` object is passed to `createApp` and on to `routes` and middleware such as `auditSearchRequest`.

## Request pipeline order

`createApp` in `server/app.ts` registers, in order: health checks (`/health`, `/info`, `/ping`, before any auth), web security (helmet + CSP nonce), session (+ `X-Request-Id`), request parsing, static resources, Nunjucks, authentication, authorisation, CSRF, current-user enrichment, telemetry user metadata, routes, 404 handler, error handler. See [Components: web middleware](components/web-middleware.md) for each stage.

## Key design decisions

| Decision | Reason / evidence |
| --- | --- |
| Health endpoints mounted first | Kubernetes probes use `/ping` (`helm_deploy/hmpps-template-typescript/values.yaml`) and must work without a session or login. |
| Redis optional, toggled by `REDIS_ENABLED` | Multi-pod deployments need shared sessions and token cache; local runs use `MemoryStore` / `InMemoryTokenStore` (`server/middleware/setUpWebSession.ts`, `server/data/index.ts`). |
| Config via env with production-required guard | `get()` in `server/config.ts` throws on missing vars in production when `requireInProduction` is set; defaults suit local docker-compose. |
| Shared HMPPS libraries for auth, REST, audit, health, telemetry | `@ministryofjustice/hmpps-*` packages replace hand-written clients. |
| Build with esbuild into `dist/`, runtime image without npm | `esbuild/`, `Dockerfile` (multi-stage; runtime `hmpps-node:26-alpine-runtime`, runs as UID 2000). |
| Token verification toggleable | `TOKEN_VERIFICATION_ENABLED` (default false; true in Helm values) gates `VerificationClient` behaviour via config passed in `setUpAuthentication`. |

## Directory layout

| Path | Role |
| --- | --- |
| `server.ts` | Process entry: imports telemetry first, starts listener. |
| `server/` | Application code (`app.ts`, `config.ts`, `routes/`, `middleware/`, `services/`, `data/`, `views/`, `utils/`). |
| `assets/` | Front-end SCSS and TS bundled by esbuild. |
| `esbuild/` | Build/watch scripts that also restart the dev server. |
| `integration_tests/` | Playwright specs, page objects and WireMock stubs. |
| `helm_deploy/` | Helm chart and per-environment values (dev, preprod, prod). |
| `.github/workflows/` | CI/CD pipeline and security scans. |
| `logger.ts` | Bunyan logger shared across the app. |

See [Interfaces](interfaces.md) for external contracts and [Development](development.md) for build and deploy.
