---
title: Development, CI and deployment
summary: Build, run, test and deploy commands, CI pipeline stages, environments and key configuration for hmpps-digital-prison-services.
order: 50
sources:
  - package.json
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-digital-prison-services/values.yaml
  - server/config.ts
  - Dockerfile
---
# Development, CI and deployment

## Tooling

Node `^26`, npm `^12` (`package.json` engines; `.nvmrc`). Build is esbuild (`esbuild/esbuild`), tests are Jest (unit) and Cypress (integration with WireMock-style mock APIs in `integration_tests/mockApis/`). More detail is in `readme/building_and_running.md`, `readme/testing.md`, `readme/maintenance.md`.

| Command | Purpose |
|---|---|
| `npm run setup` | `npm ci` |
| `npm run build` | esbuild bundle to `dist/` |
| `npm run start:dev` | Watch build |
| `npm start` | `node dist/server.js` piped through bunyan |
| `npm run start-feature` / `start-feature:dev` | Run with `feature.env` (for integration tests) |
| `npm run lint` / `typecheck` | ESLint, `tsc` for app, integration tests and assets |
| `npm test` | Jest with `--experimental-vm-modules` |
| `npm run int-test` / `int-test-ui` | Cypress |
| `npm run security_audit` | `audit-ci` |

Pre-commit hooks run gitleaks, lint-staged, typecheck and tests.

## CI/CD

`.github/workflows/pipeline.yml` reuses `ministryofjustice/hmpps-github-actions` workflows: node build → unit tests and Cypress integration tests; helm lint for dev/preprod/prod; on `main` only: docker build to `ghcr.io/ministryofjustice/hmpps-digital-prison-services` (SBOM, signed) → deploy `dev` → `preprod` → `prod`. Separate workflows run CodeQL, Snyk, Veracode and npm dependency scans.

## Deployment

Helm chart in `helm_deploy/hmpps-digital-prison-services` with per-env `values-dev.yaml`, `values-preprod.yaml`, `values-prod.yaml`. Probes hit `/ping`. Secrets come from Kubernetes secrets (Contentful, Sentry DSN, OAuth client credentials, session secret, ElastiCache Redis, audit SQS); product id `DPS019`.

## Configuration

All in `server/config.ts`. Local defaults point at localhost; variables marked required in production throw at start-up when absent. Key groups: `HMPPS_AUTH_URL`, `API_CLIENT_ID/SECRET`, `SYSTEM_CLIENT_ID/SECRET`, `PRISON_API_URL`, `PRISONER_SEARCH_API_URL`, `HEALTH_AND_MEDICATION_API_URL`, `LOCATIONS_INSIDE_PRISON_API_URL`, `COMPONENT_API_URL`, `GOTENBERG_API_URL`, `TOKEN_VERIFICATION_API_URL`, `CONTENTFUL_*`, `REDIS_*`, `SESSION_SECRET`, `AUDIT_ENABLED`, `SENTRY_DSN`, feature flags. In `dev` only the auth and token verification health checks are included in `/health` (`server/middleware/setUpHealthChecks.ts`).
