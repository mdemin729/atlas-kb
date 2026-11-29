---
title: Interfaces
summary: HTTP routes and health endpoints this UI serves, and the HMPPS Auth, Token Verification, Mailbox Register API, Redis, SQS and npm dependencies it consumes.
order: 20
provides:
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /ping"
  - kind: http-endpoint
    name: "GET /info"
  - kind: service
    name: "ghcr.io/ministryofjustice/hmpps-manage-custody-mailbox-register"
    note: Container image of the web UI
consumes:
  - kind: service
    name: "hmpps-auth"
    note: OAuth2 authorize, token, sign-out; HMPPS_AUTH_URL
  - kind: service
    name: "token-verification-api"
    note: Token verification; TOKEN_VERIFICATION_API_URL
  - kind: service
    name: "hmpps-manage-custody-mailbox-register-api"
    note: Backend; MAILBOX_REGISTER_API_URL
  - kind: http-endpoint
    name: "GET /local-delivery-unit-mailboxes"
  - kind: http-endpoint
    name: "POST /local-delivery-unit-mailboxes"
  - kind: http-endpoint
    name: "GET /local-delivery-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "PUT /local-delivery-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "DELETE /local-delivery-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "GET /offender-management-unit-mailboxes"
  - kind: http-endpoint
    name: "POST /offender-management-unit-mailboxes"
  - kind: http-endpoint
    name: "GET /offender-management-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "PUT /offender-management-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "DELETE /offender-management-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "GET /probation-teams"
  - kind: http-endpoint
    name: "POST /probation-teams"
  - kind: http-endpoint
    name: "GET /probation-teams/{id}"
  - kind: http-endpoint
    name: "PUT /probation-teams/{id}"
  - kind: http-endpoint
    name: "DELETE /probation-teams/{id}"
  - kind: http-endpoint
    name: "GET /prison-codes"
  - kind: datastore
    name: "elasticache-redis"
    note: Session store and token cache
  - kind: topic
    name: "AUDIT_SQS_QUEUE_URL"
    note: HMPPS audit SQS queue; disabled in prod values
  - kind: package
    name: "@ministryofjustice/hmpps-auth-clients"
  - kind: package
    name: "@ministryofjustice/hmpps-rest-client"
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
    name: "@aws-sdk/client-sqs"
---
# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /health`, `GET /info`, `GET /ping` | Health (checks Auth, Token Verification, Mailbox Register API), build info, liveness | `server/middleware/setUpHealthChecks.ts` |
| http-endpoint (UI) | `/`, `/local-delivery-unit-mailboxes`, `/offender-management-unit-mailboxes`, `/probation-teams` (+ `/new`, `/:id/edit`, `/:id/delete`, `POST`, `DELETE`) | HTML pages, role-gated; browser-only, not an API. Not listed in the machine-readable `provides` | `server/routes/index.ts` |
| http-endpoint (UI) | `/sign-in`, `/sign-in/callback`, `/sign-out`, `/account-details`, `/autherror`, `/access-denied` | OAuth2 sign-in flow | `server/middleware/setUpAuthentication.ts` |
| service | `ghcr.io/ministryofjustice/hmpps-manage-custody-mailbox-register` | Container image, port 3000 | `helm_deploy/hmpps-manage-custody-mailbox-register/values.yaml` |

Public host (prod): `manage-custody-mailbox-register.hmpps.service.justice.gov.uk` (`helm_deploy/values-prod.yaml`).

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` | OAuth2 `/oauth/authorize`, `/oauth/token`, `/sign-out`, `/account-details`, health `/health/ping`; prod `https://sign-in.hmpps.service.justice.gov.uk/auth` | `server/middleware/setUpAuthentication.ts`, `server/config.ts` |
| service | `token-verification-api` | Token verification, health `/health/ping`; prod `https://token-verification-api.prison.service.justice.gov.uk` | `server/config.ts`, `helm_deploy/values-prod.yaml` |
| service | `hmpps-manage-custody-mailbox-register-api` | Backend REST API (name inferred from the prod host `manage-custody-mailbox-register-api.hmpps.service.justice.gov.uk`) | `server/config.ts`, `helm_deploy/values-prod.yaml` |
| http-endpoint | `/local-delivery-unit-mailboxes[/{id}]` | GET, POST, PUT, DELETE with user token | `server/data/mailboxes/mailboxRegisterApiClient.ts` |
| http-endpoint | `/offender-management-unit-mailboxes[/{id}]` | GET, POST, PUT, DELETE (delete sent without user token) | same |
| http-endpoint | `/probation-teams[/{id}]` | GET, POST, PUT, DELETE | same |
| http-endpoint | `GET /prison-codes` | Prison code to name map | same |
| datastore | `elasticache-redis` | Kubernetes secret giving `REDIS_HOST`, `REDIS_AUTH_TOKEN` | `helm_deploy/hmpps-manage-custody-mailbox-register/values.yaml` |
| topic | `AUDIT_SQS_QUEUE_URL` | SQS queue URL from secret `sqs-hmpps-audit-secret` (commented out); `AUDIT_ENABLED=false` in prod | `server/data/hmppsAuditClient.ts`, `server/config.ts` |
| service | Azure Application Insights | `APPLICATIONINSIGHTS_CONNECTION_STRING` | `server/utils/azureAppInsights.ts` |
| package | `@ministryofjustice/hmpps-auth-clients`, `hmpps-rest-client`, `hmpps-monitoring`, `hmpps-azure-telemetry`, `frontend`; `govuk-frontend`, `express`, `passport-oauth2`, `@aws-sdk/client-sqs`, plus others | Runtime npm dependencies | `package.json` |

Secrets and config (names only): `AUTH_CODE_CLIENT_ID/SECRET`, `CLIENT_CREDS_CLIENT_ID/SECRET`, `SESSION_SECRET`, `REDIS_AUTH_TOKEN`; full list in [development](development.md).
