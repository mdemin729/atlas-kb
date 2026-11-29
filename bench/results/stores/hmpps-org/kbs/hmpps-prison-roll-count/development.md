---
title: Development and deployment
summary: Commands, tooling, tests, CI pipeline, Helm deployment and environment variables for running and shipping the prison roll count app.
order: 60
sources:
  - package.json
  - README.md
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-prison-roll-count/values.yaml
  - server/config.ts
---

# Development and deployment

## Tooling

Node `^26` and npm `^11` per `package.json` engines (README says node v24; `.nvmrc` exists). TypeScript, esbuild (`esbuild/`), SCSS, Jest (unit, `server/**/*.test.ts`), Cypress with wiremock (`integration_tests/`), ESLint/Prettier.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run setup` | `npm ci` plus npm script allowlist |
| `npm run start:dev` | esbuild watch + dev server |
| `npm run build` / `npm start` | production build / run `dist/server.js` |
| `npm run lint`, `npm run typecheck` | ESLint; `tsc` for app and integration tests |
| `npm test` | Jest |
| `docker-compose -f docker-compose-test.yml up` then `npm run start-feature` and `npm run int-test` | Cypress against wiremock, using `feature.env` |

Copy `.env.example` to `.env` for local runs; `docker-compose.yml` starts dependencies such as hmpps-auth.

## CI/CD

`.github/workflows/pipeline.yml` reuses `ministryofjustice/hmpps-github-actions@v2` workflows: node build → unit and integration tests → helm lint (dev, preprod, prod) → Docker image to `ghcr.io` (main only) → deploy dev → preprod → prod. Security workflows: Snyk, Veracode, npm audit, gitleaks.

## Configuration

All settings are read in `server/config.ts`; most are required in production. Key variables: `HMPPS_AUTH_URL`, `PRISON_API_URL`, `LOCATIONS_INSIDE_PRISON_API_URL`, `PRISONER_SEARCH_API_URL`, `TOKEN_VERIFICATION_API_URL`, `COMPONENT_API_URL`, `REDIS_ENABLED`, `PAGE_SIZE`, `FLAG_E_ROLL_REBUILD`, `AUDIT_ENABLED`. Helm: `helm_deploy/hmpps-prison-roll-count/values.yaml` (4 replicas, port 3000, probes `/ping`, product id `DPS118`) with `values-dev|preprod|prod.yaml` overrides for hostnames and API URLs. Secrets come from Kubernetes secrets `hmpps-prison-roll-count`, `elasticache-redis`, `application-insights`, `session-secret`, `sqs-hmpps-audit-secret`.

## Note

`README.md` is still the generic HMPPS TypeScript template text; rely on the code for behaviour.
