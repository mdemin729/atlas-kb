---
title: Development, testing and deployment
summary: How to run, build, test and deploy the template app - npm scripts, docker-compose, esbuild, Playwright with WireMock, CI pipeline, Helm and environment variables.
order: 50
sources:
  - package.json
  - README.md
  - docker-compose.yml
  - docker-compose-test.yml
  - feature.env
  - Dockerfile
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-template-typescript/values.yaml
  - helm_deploy/values-dev.yaml
  - server/config.ts
---

# Development, testing and deployment

## Tooling

Node `^26` and npm `^12` (`package.json` engines, `.nvmrc`). Use `npm run setup` (an `npm ci` plus allow-listed install scripts) rather than `npm install`. Pre-commit hooks (`hmpps-precommit-hooks`, `.pre-commit-config.yaml`) scan for secrets (gitleaks config in `.gitleaks/`).

## Scripts

| Script | What it does |
| --- | --- |
| `npm run build` | `node esbuild/esbuild`: bundles server, assets, copies views into `dist/`. |
| `npm run start:dev` | esbuild watch mode; restarts the server on each build (`ServerManager`). |
| `npm start` | `node dist/server.js` piped through `bunyan`. |
| `npm run start-feature[:dev]` | Runs with `feature.env` (ports and URLs pointing at WireMock on 9091, `PORT=3007`). |
| `npm run lint` / `typecheck` | ESLint (max-warnings 0); `tsc` for server, `integration_tests`, `assets/js`. |
| `npm test` | Jest (ts-jest, ESM VM modules) unit tests alongside source as `*.test.ts`. |
| `npm run int-test` | Playwright specs in `integration_tests/specs`. |
| `npm run security_audit` | `audit-ci` with `audit-ci.json`. |

## Local run

`docker compose up` starts `hmpps-auth` (host port 9090), `hmpps-template-kotlin` as the example API (8080), and the `app` (3000). For development use `docker compose up --scale=app=0`, copy `.env.example` to `.env`, then `npm run start:dev`. Seed login: `AUTH_USER` / `password123456` (README).

## Integration tests

`docker compose -f docker-compose-test.yml up` starts WireMock on host port 9091. `integration_tests/mockApis/` (`hmppsAuth.ts`, `tokenVerification.ts`, `exampleApi.ts`, `wiremock.ts`) stub the three upstreams via the WireMock admin API `http://localhost:9091/__admin`. The app runs with `feature.env`, then Playwright drives it.

## Configuration

All config is in `server/config.ts`. Required in production: `BUILD_NUMBER`, `PRODUCT_ID`, `GIT_REF`, `GIT_BRANCH`, `REDIS_ENABLED`, `REDIS_HOST`, `SESSION_SECRET`, `HMPPS_AUTH_URL`, `AUTH_CODE_CLIENT_ID/SECRET`, `CLIENT_CREDS_CLIENT_ID/SECRET`, `TOKEN_VERIFICATION_API_URL`, `EXAMPLE_API_URL`, `INGRESS_URL`. Optional: `PORT`, `NO_HTTPS`, `REDIS_PORT`, `REDIS_AUTH_TOKEN`, `REDIS_TLS_ENABLED`, `WEB_SESSION_TIMEOUT_IN_MINUTES` (default 120), timeouts per API, `AUDIT_*`, `ENVIRONMENT_NAME`, `APPLICATIONINSIGHTS_CONNECTION_STRING`, `DEBUG_TELEMETRY`.

## CI/CD

`.github/workflows/pipeline.yml` reuses `ministryofjustice/hmpps-github-actions` workflows (`@v2`): `node_build` -> `node_unit_tests` and `node_integration_tests` -> `build` (Docker image to ECR, signed with SBOM, only on `main` with push enabled) -> `deploy_dev`. `helm_lint` runs for dev, preprod, prod. Preprod and prod deploy jobs are present but commented out. Separate workflows run CodeQL, Snyk, Veracode, and npm dependency audits.

## Deployment

Helm chart `helm_deploy/hmpps-template-typescript` depends on `generic-service` 3.17 and `generic-prometheus-alerts` 2.1 from `https://ministryofjustice.github.io/hmpps-helm-charts`. Container port 3000, probes on `/ping`, 4 replicas by default (2 in dev). Secrets come from Kubernetes secrets created by Terraform (see [Interfaces](interfaces.md)). Dev host: `template-typescript-dev.hmpps.service.justice.gov.uk`. The Docker image is multi-stage and fails the build if `BUILD_NUMBER`, `GIT_REF` or `GIT_BRANCH` is missing.
