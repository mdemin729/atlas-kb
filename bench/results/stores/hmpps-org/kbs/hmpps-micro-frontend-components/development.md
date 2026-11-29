---
title: Development and deployment
summary: How to build, run, test and deploy the service, CI pipeline stages, helm configuration and key environment variables.
order: 40
sources:
  - package.json
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-micro-frontend-components/values.yaml
  - server/config.ts
  - Dockerfile
---

# Development and deployment

## Tooling

Node `^26`, npm `^12` (`package.json` engines; `.nvmrc`). TypeScript 6, Express 5, Nunjucks, esbuild, Jest, Cypress, ESLint/Prettier, gitleaks pre-commit.

## Commands

| Command | Purpose |
|---|---|
| `npm run setup` | `npm ci` |
| `npm run build` | `node esbuild/esbuild` (bundles server, assets, OpenAPI spec into `dist/`) |
| `npm run start:dev` | esbuild watch mode |
| `npm start` | `node dist/server.js` piped through bunyan |
| `npm run start-feature` / `start-feature:dev` | run with `feature.env` (for integration tests) |
| `npm test` / `test:ci` | Jest (needs `--experimental-vm-modules`) |
| `npm run int-test` | Cypress (wiremock APIs in `integration_tests/mockApis`) |
| `npm run lint`, `typecheck` | static checks |
| `docker-compose.yml` | local dependencies (Redis etc.; contents not examined in detail) |

`.env.example` documents local variables. Use `/develop` after logging in via HMPPS Auth to preview components.

## CI/CD

`.github/workflows/pipeline.yml`: node build → unit tests (Redis 7) and integration tests → helm lint (dev, preprod, prod) → on `main`, docker build to `ghcr.io` (SBOM, signed) → deploy dev → preprod → prod using shared workflows from `ministryofjustice/hmpps-github-actions@v2`. Security scans (CodeQL, Snyk, Veracode, npm audit) are separate workflows.

## Configuration

All config is env-driven in `server/config.ts`: `get(name, fallback, {requireInProduction})` throws in production if a required variable is missing. Notable groups: `HMPPS_AUTH_URL`, `TOKEN_VERIFICATION_*`, `*_API_URL` for upstreams, `REDIS_*`, `CONTENTFUL_*`, `SENTRY_*`, `INGRESS_URL`, `NEW_DPS_URL`/`OLD_DPS_URL`, and one URL per linked service (`serviceUrls`). Secrets are loaded from Kubernetes secrets (see `values.yaml` `namespace_secrets`). Per-environment values files `values-dev|preprod|prod.yaml` live in `helm_deploy/` (not examined here). Product ID `DPS019`.
