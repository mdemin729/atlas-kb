---
title: Development and deployment
summary: How to install, run, test, lint and deploy the service, including npm scripts, docker-compose files, CI pipeline stages, Helm environments and configuration.
order: 50
sources:
  - package.json
  - README.md
  - docker-compose-test.yml
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-change-someones-cell/values.yaml
  - helm_deploy/values-prod.yaml
  - Dockerfile
---

# Development and deployment

## Tooling

Node `^24`, npm `^12` (`engines`, `.nvmrc`), TypeScript, Sass, Jest (unit, tests match `server/**/*.test.ts`), Cypress (`integration_tests/e2e`), ESLint with `@ministryofjustice/eslint-config-hmpps`, Prettier, husky/lint-staged and gitleaks pre-commit hooks.

## Commands

| Task | Command |
|---|---|
| Install | `npm run setup` (`npm ci` + script allow-list check) |
| Build | `npm run build` (sass, `tsc`, copy views to `dist/`) |
| Dev server | `npm run start:dev` (nodemon, tsc watch, sass watch) |
| Run built app | `npm start` (`dist/server.js`) |
| Lint / types | `npm run lint`, `npm run typecheck` |
| Unit tests | `npm test` (`test:ci` runs in band) |
| Integration | start `docker compose -f docker-compose-test.yml up` (Redis 8.10 and wiremock on 9091), then `npm run start-feature` (loads `feature.env`) and `npm run int-test` |
| Dependency audit | `npm run security_audit` |

Local runtime needs HMPPS Auth and Redis (`docker compose up` per `README.md`). The README's mention of CircleCI is stale; CI is GitHub Actions.

## Configuration

All config is env-driven in `server/config.ts`; in production `requireInProduction` variables throw if absent. Defaults point to localhost ports. Main groups: `*_API_URL` per upstream, `HMPPS_AUTH_URL`, `SYSTEM_CLIENT_*`, `API_CLIENT_*`, `SESSION_SECRET`, `REDIS_*`, `AUDIT_*`, `GOOGLE_ANALYTICS_*`, `INGRESS_URL`, `DPS_URL`, `PRISONER_PROFILE_URL`, `ESTABLISHMENT_ROLL_URL`. Session expiry is `WEB_SESSION_TIMEOUT_IN_MINUTES` (default 120). Secrets come from Kubernetes secrets listed in the chart values (names in [Interfaces](interfaces.md)).

## CI/CD

`.github/workflows/pipeline.yml`: node build (`build.yml`) → unit tests and Redis/wiremock integration tests (shared `ministryofjustice/hmpps-github-actions` workflows) → helm lint for dev, preprod, prod → on `main` build and push the image to `ghcr.io` → deploy to `dev`, then `preprod`, then `prod` automatically in sequence. Separate workflows run npm dependency, Snyk and Veracode scans, and `deploy_to_env.yml` allows manual deploys.

## Deployment

Helm chart `helm_deploy/hmpps-change-someones-cell` uses the `generic-service` and `generic-prometheus-alerts` charts: 4 replicas, port 3000, `/ping` probes, metrics on 3001, IRSA service account `hmpps-change-someones-cell-audit` for SQS audit, product id `DPS059`. Per-environment hostnames and upstream URLs are in `helm_deploy/values-{dev,preprod,prod}.yaml`; prod host is `change-someones-cell.prison.service.justice.gov.uk`.
