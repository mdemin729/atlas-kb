---
title: Development, testing and deployment
summary: How to run hmpps-manage-users locally (docker compose stack or start:dev), the environment variables, Jest and Playwright/WireMock tests, the esbuild build, and the GitHub Actions to Helm deploy pipeline.
order: 100
sources:
  - README.md
  - package.json
  - server/config.ts
  - .env.example
  - feature.env
  - docker-compose.yml
  - docker-compose-test.yml
  - playwright.config.ts
  - Dockerfile
  - esbuild/esbuild.js
  - .github/workflows/pipeline.yml
  - .github/workflows/deploy_feature_branch.yml
  - helm_deploy/hmpps-manage-users/values.yaml
---

# Development, testing and deployment

## Tooling

| Tool | Version / notes | Evidence |
|---|---|---|
| Node | `^26` (`.nvmrc`; the image is `ghcr.io/ministryofjustice/hmpps-node:26-alpine`) | `package.json` `engines`, `Dockerfile` |
| npm | `^12` | `package.json` |
| Build | esbuild (`esbuild/*.js`) with Sass, a manifest and a typecheck plugin. `node esbuild/esbuild --watch` rebuilds and restarts the server | `esbuild/esbuild.js` |
| TypeScript | `^6`. `npm run typecheck` checks the server, `integration_tests` and `assets/js` | `package.json` |
| Lint | `eslint` with `@ministryofjustice/eslint-config-hmpps`, `--max-warnings 0` | `eslint.config.mjs` |
| Pre-commit | `hmpps-precommit-hooks` (`prepare` script), `.pre-commit-config.yaml` | `package.json` |

## Running locally

1. Copy `.env.example` to `.env`. It sets Redis and token verification off, plus the client ids and secrets for the local Auth seed data.
2. Start the dependencies with `docker compose up --scale=app=0` (`docker-compose.yml`):

   | Service | Port |
   |---|---|
   | `hmpps-auth` | 9090 |
   | `manage-users-api` | 9091 |
   | `nomis-user-roles-api` | 8082 |
   | `hmpps-external-users-api` | 8083 |
   | `hmpps-audit-api` | 8084 |
   | `redis` | 6379 |
   | `auth-db` (Postgres) | 5432 |
   | `audit-db` (Postgres) | 5433 |
   | `localstack` (SQS) | 4566–4597 |

   Running `docker compose up` without `--scale` also builds and starts the app itself on port 3000.
3. Run `npm run setup` (which is `npm ci`), then `npm run start:dev`. The UI is served at `http://localhost:3000`.

Notes on the local setup:

- The Auth and Audit services are needed only for the parts that use them. Audit needs `AUDIT_ENABLED=true` (README).
- The compose file's `app` service sets `HMPPS_AUTH_URL` to the internal hostname (`http://hmpps-auth:8080/auth`) and `HMPPS_AUTH_EXTERNAL_URL` to `http://localhost:9090/auth`. This is why the config separates the two Auth URLs: the browser and the server reach Auth at different addresses.
- `NO_HTTPS=true` turns off the secure-cookie flag even when `NODE_ENV=production`.

## Configuration

Every setting is read in `server/config.ts`. Settings marked "prod-required" throw at startup when they are missing and `NODE_ENV=production`.

| Variable | Default | Purpose |
|---|---|---|
| `HMPPS_AUTH_URL` (prod-required), `HMPPS_AUTH_EXTERNAL_URL` | `http://localhost:9090/auth` | Server-side and browser-facing Auth URLs |
| `AUTH_CODE_CLIENT_ID` / `_SECRET` (prod-required) | `clientid` / `clientsecret` | OAuth2 authorization-code client |
| `CLIENT_CREDS_CLIENT_ID` / `_SECRET` (prod-required) | same | System client. Configured, but no system-token calls exist in the code |
| `MANAGE_USERS_API_URL` (prod-required) | `http://localhost:8081` | hmpps-manage-users-api |
| `TOKEN_VERIFICATION_API_URL` (prod-required), `TOKEN_VERIFICATION_ENABLED` | `http://localhost:8100`, `false` | Token verification |
| `*_TIMEOUT_RESPONSE` / `*_TIMEOUT_DEADLINE` | 10000 ms for Auth, 5000 ms for the others | HTTP timeouts |
| `REDIS_ENABLED`, `REDIS_HOST` (prod-required), `REDIS_PORT`, `REDIS_AUTH_TOKEN`, `REDIS_TLS_ENABLED` | `false`, `localhost`, 6379 | Session and token store |
| `SESSION_SECRET` (prod-required), `WEB_SESSION_TIMEOUT_IN_MINUTES` | —, 120 | Session |
| `INGRESS_URL` (prod-required) | `http://localhost:3000` | OAuth callback and sign-out redirect base |
| `AUDIT_ENABLED`, `AUDIT_SQS_QUEUE_URL`, `AUDIT_SERVICE_NAME`, `AUDIT_SQS_REGION` | `false`, localstack URL, `UNASSIGNED`, `eu-west-2` | Audit. The queue URL and service name become prod-required when audit is enabled |
| `DPS_ENDPOINT_URL` | `http://localhost:3000` | Link back to DPS |
| `ROLE_REMOVAL_SERVICE_NOW_LINK` | `#` | ServiceNow link for centrally managed roles |
| `MAX_BULK_ROLES_SELECTION` | 5 | Maximum number of roles per bulk job |
| `DPS_SEARCH_DOWNLOAD_LINK_LIMIT` | 20000 | Hide the DPS download link above this many results |
| `MANAGE_USER_ALLOW_LIST_ENABLED`, `_ENVIRONMENT_LABEL`, `_PAGE_SIZE`, `_DOWNLOAD_LIMIT` | `false`, `localhost`, 20, 20000 | Allow list feature |
| `SWITCH_ACCOUNT_ENABLED` | `false` | `/switch-account` route and header link |
| `ENVIRONMENT_NAME` | empty | Phase banner text. Shown in green for `PRE-PRODUCTION` |
| `BUILD_NUMBER`, `GIT_REF`, `GIT_BRANCH`, `PRODUCT_ID` (prod-required) | placeholders | `/info` and telemetry |
| `APPLICATIONINSIGHTS_CONNECTION_STRING`, `DEBUG_TELEMETRY` | — | Azure telemetry (`server/utils/azureAppInsights.ts`) |
| `PORT` | 3000 | Listen port |

## Tests

| Kind | Command | Notes |
|---|---|---|
| Unit | `npm test` (`npm run test:ci` runs in band) | Jest with ts-jest. Tests sit next to the code (`*.test.ts`). The API client is tested with `nock`; routers with `supertest` via `server/routes/testutils/appSetup.ts`. Under `NODE_ENV=test` CSRF is turned off |
| Integration | `npm run int-test` / `npm run int-test-ui` | Playwright (`playwright.config.ts`), specs in `integration_tests/specs`. One worker, base URL `http://localhost:3007`, test id attribute `data-qa` |
| Integration setup | `docker compose -f docker-compose-test.yml up`, then `npm run start-feature:dev` | WireMock on port 9191 stubs Auth (`/auth`), token verification (`/verification`) and manage-users-api (`/manage-users-api`), as configured in `feature.env`. Stubs live in `integration_tests/mockApis/` |
| Security | `npm run security_audit` | `audit-ci` using `audit-ci.json` |

`feature.env` turns on the allow list (labelled `Test`) and switch-account, so their tests can run.

## Build and container

The `Dockerfile` has two stages:

1. **Build** (`hmpps-node:26-alpine`): checks that `BUILD_NUMBER`, `GIT_REF` and `GIT_BRANCH` are set, then runs `npm run setup`, `npm run build` and `npm prune --omit=dev`.
2. **Runtime** (`hmpps-node:26-alpine-runtime`): copies in `dist/` and `node_modules`, runs as UID 2000 and starts `node dist/server.js` on port 3000.

## CI/CD

`.github/workflows/pipeline.yml` runs on every push and calls the shared `ministryofjustice/hmpps-github-actions` workflows (`@v2`):

```mermaid
flowchart LR
  build["node_build"] --> unit["node_unit_tests"]
  build --> integ["node_integration_tests<br/>redis 7.0, wiremock 9191"]
  lint["helm_lint<br/>dev, stage, preprod, prod"]
  unit --> image["docker_build<br/>ghcr.io push on main only"]
  integ --> image
  image --> dev["deploy dev"]
  image --> stage["deploy stage"]
  lint --> dev
  dev --> preprod["deploy preprod"]
  preprod --> prod["deploy prod"]
```

- An image is published (with SBOM and signature) and deployed only from `main`. `workflow_dispatch` can set `push` and an extra tag.
- **Deploy order:** dev and stage deploy in parallel after the image build. Preprod waits for dev, and prod waits for preprod. Whether environment approvals gate these steps is configured outside this repository.
- `deploy_feature_branch.yml` lets you build any branch manually and deploy it to stage (the default) and/or dev.
- Separate workflows run CodeQL, npm dependency audits, Snyk and Veracode scans (`.github/workflows/security_*.yml`).

## Helm and environments

The chart in `helm_deploy/hmpps-manage-users` wraps `generic-service` and `generic-prometheus-alerts`. Per-environment files are `helm_deploy/values-{dev,stage,preprod,prod}.yaml`.

| Env | Host | Notable overrides |
|---|---|---|
| dev | `manage-users-dev.hmpps.service.justice.gov.uk` | 2 replicas, `LOG_LEVEL: debug`, modsec-non-prod |
| stage | `manage-users-stage.hmpps.service.justice.gov.uk` | 2 replicas, allow list enabled (`stage`) |
| preprod | `manage-users-preprod.hmpps.service.justice.gov.uk` | 2 replicas, allow list enabled (`pre-production`) |
| prod | `manage-users.hmpps.service.justice.gov.uk` | ServiceNow role-removal link set. The replica count is not set in this file |

Values shared by all environments: `NODE_ENV=production`, Redis with TLS, token verification on, a 60-minute session, audit on. Secrets come from Kubernetes secrets, which are listed by name in [Interfaces](interfaces.md#runtime-packages-and-configuration).

## Regenerating API types

`./generate-api-types.sh` regenerates `server/@types/manageUsersApi/index.d.ts` from the dev API's OpenAPI document. After running it, add aliases for any new schemas to `server/@types/manageUsersApiClient/index.d.ts`.
