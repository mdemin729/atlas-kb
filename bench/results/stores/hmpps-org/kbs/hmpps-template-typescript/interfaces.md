---
title: Interfaces
summary: What the template web app exposes (health endpoints, sign-in routes, container image) and what it consumes (HMPPS Auth, token verification, example API, Redis, audit SQS, HMPPS npm libraries).
order: 30
provides:
  - kind: http-endpoint
    name: "GET /health"
    note: Aggregated health including upstream APIs
  - kind: http-endpoint
    name: "GET /ping"
    note: Liveness and readiness probe
  - kind: http-endpoint
    name: "GET /info"
    note: Build and application info
  - kind: http-endpoint
    name: "GET /sign-in/callback"
    note: OAuth2 redirect URI registered with HMPPS Auth
  - kind: service
    name: "hmpps-template-typescript"
    note: Container image / Helm release, template for new HMPPS UIs
consumes:
  - kind: service
    name: "hmpps-auth"
    note: OAuth2 authorize, token, sign-out; HMPPS_AUTH_URL
  - kind: http-endpoint
    name: "GET /health/ping"
    note: Probed on each upstream API
  - kind: service
    name: "token-verification-api"
    note: Verifies user tokens; TOKEN_VERIFICATION_API_URL
  - kind: service
    name: "hmpps-template-kotlin"
    note: Example API at EXAMPLE_API_URL
  - kind: http-endpoint
    name: "GET /example/time"
    note: Called with a system token
  - kind: datastore
    name: "hmpps-template-typescript-elasticache-redis"
    note: Redis session and token store
  - kind: topic
    name: "hmpps-audit SQS queue"
    note: Audit events via AUDIT_SQS_QUEUE_URL when AUDIT_ENABLED
  - kind: package
    name: "@ministryofjustice/hmpps-auth-clients"
  - kind: package
    name: "@ministryofjustice/hmpps-rest-client"
  - kind: package
    name: "@ministryofjustice/hmpps-audit-client"
  - kind: package
    name: "@ministryofjustice/hmpps-monitoring"
  - kind: package
    name: "@ministryofjustice/hmpps-azure-telemetry"
  - kind: package
    name: "@ministryofjustice/frontend"
  - kind: package
    name: "govuk-frontend"
  - kind: package
    name: "express"
  - kind: package
    name: "passport"
  - kind: package
    name: "passport-oauth2"
  - kind: package
    name: "express-session"
  - kind: package
    name: "connect-redis"
  - kind: package
    name: "redis"
  - kind: package
    name: "helmet"
  - kind: package
    name: "csrf-sync"
  - kind: package
    name: "nunjucks"
  - kind: package
    name: "bunyan"
---

# Interfaces

The repository is a template, not a published library: nothing is released to npm (`package.json` version `0.0.1`). The image is published to ghcr.io/ECR (README badge, `.github/workflows/pipeline.yml`).

## Provides

| Kind | Name | Details | Evidence |
| --- | --- | --- | --- |
| http-endpoint | `GET /health` | Aggregated status plus one component per upstream in `config.apis` | `server/middleware/setUpHealthChecks.ts` |
| http-endpoint | `GET /ping` | Liveness/readiness probe path | `server/middleware/setUpHealthChecks.ts`, `helm_deploy/hmpps-template-typescript/values.yaml` |
| http-endpoint | `GET /info` | Application info (build number, git ref) | `server/middleware/setUpHealthChecks.ts`, `server/applicationInfo.ts` |
| http-endpoint | `GET /sign-in/callback` | OAuth2 callback; client must be registered with this redirect | `server/middleware/setUpAuthentication.ts` |
| http-endpoint (UI, not in front matter) | `/`, `POST /perform-search`, `/sign-in`, `/sign-out`, `/account-details`, `/autherror` | Browser-facing pages; session-authenticated | `server/routes/index.ts`, `server/middleware/setUpAuthentication.ts` |
| service | `hmpps-template-typescript` | Docker image, port 3000, Helm release; dev host `template-typescript-dev.hmpps.service.justice.gov.uk` | `Dockerfile`, `helm_deploy/values-dev.yaml` |

## Consumes

| Kind | Name | Details | Evidence |
| --- | --- | --- | --- |
| service | `hmpps-auth` | `/oauth/authorize`, `/oauth/token`, `/sign-out`, `/account-details`; dev URL `https://sign-in-dev.hmpps.service.justice.gov.uk/auth` | `server/middleware/setUpAuthentication.ts`, `helm_deploy/values-dev.yaml`, `docker-compose.yml` |
| service | `token-verification-api` | Token check via `VerificationClient`; dev `https://token-verification-api-dev.prison.service.justice.gov.uk`; toggled by `TOKEN_VERIFICATION_ENABLED` | `server/middleware/setUpAuthentication.ts`, `server/config.ts` |
| service | `hmpps-template-kotlin` | Example downstream API (`EXAMPLE_API_URL`; dev `https://template-kotlin-dev.hmpps.service.justice.gov.uk`) | `server/data/exampleApiClient.ts`, `docker-compose.yml`, `helm_deploy/values-dev.yaml` |
| http-endpoint | `GET /example/time` | Returns a string; system token | `server/data/exampleApiClient.ts:18` |
| http-endpoint | `GET /health/ping` | Health probe on each configured upstream | `server/config.ts`, `server/middleware/setUpHealthChecks.ts` |
| datastore | `hmpps-template-typescript-elasticache-redis` | K8s secret supplying `REDIS_HOST` and `REDIS_AUTH_TOKEN`; sessions (`connect-redis`) and auth token store | `helm_deploy/hmpps-template-typescript/values.yaml`, `server/data/redisClient.ts` |
| topic | `hmpps-audit SQS queue` | Via `AUDIT_SQS_QUEUE_URL`, region `eu-west-2`; disabled by default (`AUDIT_ENABLED=false`); queue name is deployment-specific | `server/config.ts`, `server/services/index.ts` |
| other | Azure Application Insights | `APPLICATIONINSIGHTS_CONNECTION_STRING` | `server/utils/azureAppInsights.ts` |
| other | Secrets (names only) | `CLIENT_CREDS_CLIENT_ID/SECRET`, `AUTH_CODE_CLIENT_ID/SECRET`, `SESSION_SECRET`, `REDIS_AUTH_TOKEN` | `helm_deploy/hmpps-template-typescript/values.yaml` |
| package | `@ministryofjustice/hmpps-auth-clients`, `hmpps-rest-client`, `hmpps-audit-client`, `hmpps-monitoring`, `hmpps-azure-telemetry`, `frontend` | HMPPS shared libraries | `package.json` |
| package | `express`, `passport`, `passport-oauth2`, `express-session`, `connect-redis`, `redis`, `helmet`, `csrf-sync`, `nunjucks`, `bunyan`, `govuk-frontend` | Runtime framework dependencies (a subset of `dependencies`) | `package.json` |
