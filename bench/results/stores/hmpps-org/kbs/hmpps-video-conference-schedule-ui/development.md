---
title: Development and deployment
summary: How to build, run, test and deploy the UI, including environment variables, feature toggles, CI pipeline and Helm configuration.
order: 50
sources:
  - package.json
  - README.md
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-video-conference-schedule-ui/values.yaml
  - server/config.ts
---
# Development and deployment

## Tooling

Node `^24`, npm `^11` (`package.json` engines), TypeScript, esbuild (`esbuild/`), Jest unit tests, Playwright integration tests with Wiremock stubs (`integration_tests/`), ESLint/Prettier.

## Commands

| Command | Purpose |
|---|---|
| `npm run setup` | `npm ci` plus script allow-list |
| `npm run build` | esbuild bundle of server, JS, SCSS to `dist/` |
| `npm run start:dev` | Watch mode |
| `npm run start` | Run `dist/server.js` |
| `npm run lint` / `typecheck` / `test` | Quality checks |
| `docker-compose up -d` | Local Redis |
| `docker compose -f docker-compose-test.yml up` then `npm run start-feature` and `npm run int-test` | Integration tests (`feature.env`) |

Local runs normally target DEV APIs using a `.env` file; the README lists the needed variables. Client credentials come from team members.

## Configuration

All in `server/config.ts`. Production-required variables include `HMPPS_AUTH_URL`, `API_CLIENT_ID/SECRET`, `SYSTEM_CLIENT_ID/SECRET`, `SESSION_SECRET`, `REDIS_HOST`, `REDIS_ENABLED`, `INGRESS_URL`, `DPS_URL`, `ACTIVITIES_AND_APPOINTMENTS_URL`, `OFFICIAL_VISITS_URL`, `APPLICATIONINSIGHTS_CONNECTION_STRING` and each `*_API_URL`. Timeouts are `*_TIMEOUT_RESPONSE` / `*_TIMEOUT_DEADLINE` (30s default, 5s for token verification and components).

Feature toggles: `FEATURE_TEMPORARY_BLOCKING_LOCATIONS`, `FEATURE_INCLUDE_OFFICIAL_VISITS`, `FEATURE_AVAILABILITY_CHECKER_PRISONS`, `FEATURE_WORKING_WEEK_AVAILABILITY_CHECKER`, `FEATURE_TIMELINE_AVAILABILITY_CHECKER`, `FEATURE_PRINT_VIEW_AVAILABILITY_CHECKER`.

## CI/CD

`.github/workflows/pipeline.yml`: node build, unit tests, integration tests (with Redis), helm lint for dev/preprod/prod; on `main` builds a Docker image to `ghcr.io/ministryofjustice/hmpps-video-conference-schedule-ui` and deploys sequentially dev, preprod, prod (Slack notification on prod) using shared `ministryofjustice/hmpps-github-actions` workflows. Security workflows: npm audit, Snyk, Veracode.

## Deployment

Helm chart in `helm_deploy/` (generic-service), 4 replicas, port 3000, probes on `/ping`, IRSA service account `hmpps-book-a-video-link`, product id `DPS093`. Secrets come from Kubernetes secrets `hmpps-video-conference-schedule-ui`, `application-insights`, `elasticache-redis`, `sqs-hmpps-audit-secret` and `feature-toggles`. Prod host: `video-conference-schedule.prison.service.justice.gov.uk` (`helm_deploy/values-prod.yaml`).
