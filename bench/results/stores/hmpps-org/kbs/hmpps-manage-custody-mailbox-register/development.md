---
title: Development, testing and deployment
summary: How to set up, run, test, build and deploy the mailbox register UI, including env vars, CI pipeline and Helm environments.
order: 50
sources:
  - package.json
  - README.md
  - Dockerfile
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-manage-custody-mailbox-register/values.yaml
  - helm_deploy/values-prod.yaml
  - server/config.ts
---
# Development, testing and deployment

## Local setup

- Node `^24`, npm `^12` (`package.json` engines; `.nvmrc`).
- `npm run setup` (npm ci plus allow-listed install scripts; plain `npm install` is discouraged).
- `docker compose up --scale=app=0` starts dependencies (HMPPS Auth etc., see `docker-compose.yml`); copy `.env.example` to `.env`.
- `npm run start:dev` builds with esbuild in watch mode. Test login `AUTH_USER` / `password123456` against local hmpps-auth (from README).

## Commands

| Command | Purpose |
|---|---|
| `npm run build` | esbuild bundle to `dist/` |
| `npm start` | `node dist/server.js` piped through bunyan |
| `npm run lint` / `typecheck` | eslint, `tsc` |
| `npm test` | Jest unit tests |
| `npm run start-feature` | start with `feature.env` against wiremock (port 9091) |
| `npm run int-test` / `int-test-ui` | Cypress (`integration_tests/e2e`: health, home, signIn, lduMailboxes, omuMailboxes, probationTeams) |
| `npm run security_audit` | audit-ci |

Cypress specs use wiremock stubs in `integration_tests/mockApis` (auth, token verification, mailbox register).

## Configuration

All in `server/config.ts`. Required in production: `BUILD_NUMBER`, `PRODUCT_ID`, `GIT_REF`, `GIT_BRANCH`, `REDIS_ENABLED`, `REDIS_HOST`, `SESSION_SECRET`, `HMPPS_AUTH_URL`, `AUTH_CODE_CLIENT_ID/SECRET`, `CLIENT_CREDS_CLIENT_ID/SECRET`, `TOKEN_VERIFICATION_API_URL`, `MAILBOX_REGISTER_API_URL`, `INGRESS_URL`. Optional: `REDIS_PORT`, `REDIS_AUTH_TOKEN`, `REDIS_TLS_ENABLED`, `HMPPS_AUTH_EXTERNAL_URL`, `TOKEN_VERIFICATION_ENABLED`, `AUDIT_*`, `*_TIMEOUT_*`, `ENVIRONMENT_NAME`, `APPLICATIONINSIGHTS_CONNECTION_STRING`.

## CI/CD

`.github/workflows/pipeline.yml` (reusable workflows from `ministryofjustice/hmpps-github-actions@v2`): node build, unit tests, integration tests, helm lint (dev/preprod/prod) on every push; on `main` build and push the image to `ghcr.io/ministryofjustice/hmpps-manage-custody-mailbox-register` (SBOM, signed), then deploy dev, then preprod, then prod (Slack notification on prod). Separate workflows run CodeQL, Snyk, Veracode and npm dependency scans.

## Deployment

Docker multi-stage build (`Dockerfile`) on `hmpps-node:24-alpine`, runtime image `-runtime`, runs as UID 2000, port 3000, `node dist/server.js`. Helm chart `helm_deploy/hmpps-manage-custody-mailbox-register` uses `generic-service`: 2 replicas, ModSecurity ingress (blocks return 406), IP allowlist groups `digital_staff_and_mojo`, `moj_cloud_platform`. Secrets come from Kubernetes secrets (client-creds, auth-code, session-secret, application-insights, `elasticache-redis`). Prod host: `manage-custody-mailbox-register.hmpps.service.justice.gov.uk`. `productId` is `DPS030` with a TODO noting it may be wrong.
