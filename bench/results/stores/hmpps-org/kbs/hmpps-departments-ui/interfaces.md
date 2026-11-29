---
title: Interfaces
summary: HTTP routes hmpps-departments-ui serves and the services, Redis, SQS, npm packages, secrets and config it consumes.
order: 20
sources:
  - server/routes/index.ts
  - server/middleware/setUpAuthentication.ts
  - server/middleware/setUpHealthChecks.ts
  - server/config.ts
  - server/data/exampleApiClient.ts
  - helm_deploy/hmpps-departments-ui/values.yaml
  - helm_deploy/values-dev.yaml
  - helm_deploy/values-prod.yaml
  - package.json
provides:
  - kind: http-endpoint
    name: "GET /"
    note: Example home page, audited as EXAMPLE_PAGE
  - kind: http-endpoint
    name: "POST /perform-search"
    note: Example audited search, then redirects to /
  - kind: http-endpoint
    name: "GET /sign-in"
  - kind: http-endpoint
    name: "GET /sign-in/callback"
    note: OAuth2 callback
  - kind: http-endpoint
    name: "GET /sign-out"
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /ping"
  - kind: http-endpoint
    name: "GET /info"
  - kind: service
    name: "ghcr.io/ministryofjustice/hmpps-departments-ui"
    note: Container image
consumes:
  - kind: service
    name: "hmpps-auth"
    note: HMPPS_AUTH_URL; oauth/authorize, oauth/token, sign-out, account-details, health/ping
  - kind: service
    name: "token-verification-api"
    note: TOKEN_VERIFICATION_API_URL; only when TOKEN_VERIFICATION_ENABLED=true
  - kind: http-endpoint
    name: "GET /example/time"
    note: Example API, EXAMPLE_API_URL (template-kotlin)
  - kind: datastore
    name: "hmpps-departments-ui-elasticache-redis"
    note: Redis for sessions and the token cache
  - kind: topic
    name: "AUDIT_SQS_QUEUE_URL"
    note: Audit SQS queue; sqs-hmpps-audit-secret, disabled by default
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
    name: "passport-oauth2"
  - kind: package
    name: "connect-redis"
  - kind: package
    name: "@aws-sdk/client-sqs"
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /` | Renders `pages/index` with the Example API time. Writes a page-view audit. | `server/routes/index.ts:15` |
| http-endpoint | `POST /perform-search` | Audits `searchTerm` via `auditSearchRequest`, then redirects to `/`. | `server/routes/index.ts:26` |
| http-endpoint | `GET /sign-in`, `GET /sign-in/callback` | Passport OAuth2 login. The callback is `${INGRESS_URL}/sign-in/callback`. | `server/middleware/setUpAuthentication.ts:51` |
| http-endpoint | `GET /sign-out`, `GET /account-details`, `GET /autherror` | Redirects to HMPPS Auth, or renders a 401 page. | `server/middleware/setUpAuthentication.ts:46` |
| http-endpoint | `GET /health`, `GET /ping`, `GET /info` | Health checks, one per configured API. Unauthenticated. | `server/middleware/setUpHealthChecks.ts:18` |
| service | `ghcr.io/ministryofjustice/hmpps-departments-ui` | Image deployed on port 3000. | `helm_deploy/hmpps-departments-ui/values.yaml:11` |

The app publishes no events and has no database of its own. Its only persistent state is the session store.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` | OAuth2 authorization-code login and client-credentials tokens. Dev: `sign-in-dev.hmpps.service.justice.gov.uk/auth`. | `server/config.ts:53`, `helm_deploy/values-dev.yaml` |
| service | `token-verification-api` | `VerificationClient.verifyToken` on each request when enabled. | `server/middleware/setUpAuthentication.ts:40`, `server/config.ts:67` |
| http-endpoint | `GET /example/time` | Example API, with a system token (`asSystem()`). Hosts: `template-kotlin(-dev).hmpps.service.justice.gov.uk`. | `server/data/exampleApiClient.ts:19` |
| datastore | Redis (`hmpps-departments-ui-elasticache-redis`) | Sessions (`connect-redis`) and the auth token cache. Uses `REDIS_HOST`, `REDIS_AUTH_TOKEN` and `REDIS_TLS_ENABLED`. | `server/middleware/setUpWebSession.ts`, `server/data/index.ts` |
| topic | Audit SQS queue (`AUDIT_SQS_QUEUE_URL`) | Written through `hmpps-audit-client`. `AUDIT_ENABLED` is `'false'` in the chart. | `server/config.ts:18`, `server/services/index.ts:10` |
| other | Azure Application Insights | `APPLICATIONINSIGHTS_CONNECTION_STRING`. | `helm_deploy/hmpps-departments-ui/values.yaml:57` |
| package | `@ministryofjustice/hmpps-auth-clients`, `-rest-client`, `-audit-client`, `-monitoring`, `-azure-telemetry`, `@ministryofjustice/frontend` | HMPPS shared libraries. | `package.json` |
| package | `express`, `passport`, `passport-oauth2`, `express-session`, `connect-redis`, `redis`, `helmet`, `csrf-sync`, `nunjucks`, `govuk-frontend`, `@aws-sdk/client-sqs` | Runtime dependencies. | `package.json` |

### Configuration and secrets (names only)

Kubernetes secrets, mapped to environment variables in `helm_deploy/hmpps-departments-ui/values.yaml`:

| Secret | Variables |
|---|---|
| `hmpps-departments-ui-client-creds` | `CLIENT_CREDS_CLIENT_ID`, `CLIENT_CREDS_CLIENT_SECRET` |
| `hmpps-departments-ui-auth-code` | `AUTH_CODE_CLIENT_ID`, `AUTH_CODE_CLIENT_SECRET` |
| `hmpps-departments-ui-session-secret` | `SESSION_SECRET` |
| `hmpps-departments-ui-elasticache-redis` | `REDIS_HOST`, `REDIS_AUTH_TOKEN` |
| `hmpps-departments-ui-application-insights` | `APPLICATIONINSIGHTS_CONNECTION_STRING` |

Plain variables set in the chart or read in `server/config.ts`:

- URLs: `HMPPS_AUTH_URL`, `HMPPS_AUTH_EXTERNAL_URL`, `TOKEN_VERIFICATION_API_URL`, `EXAMPLE_API_URL`, `INGRESS_URL`.
- Feature flags: `REDIS_ENABLED`, `TOKEN_VERIFICATION_ENABLED`, `AUDIT_ENABLED`.
- Audit: `AUDIT_SERVICE_NAME`, `AUDIT_SQS_REGION`.
- Build and runtime metadata: `PRODUCT_ID` (`DPS144`), `BUILD_NUMBER`, `GIT_REF`, `GIT_BRANCH`, `ENVIRONMENT_NAME`, `NO_HTTPS`.
