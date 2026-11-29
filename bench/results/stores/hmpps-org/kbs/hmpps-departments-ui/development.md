---
title: Development and deployment
summary: How to install, run, test, build and deploy hmpps-departments-ui, including the CI pipeline, Helm environments and local docker-compose setup.
order: 40
sources:
  - package.json
  - README.md
  - docker-compose.yml
  - .github/workflows/pipeline.yml
  - helm_deploy/values-dev.yaml
  - helm_deploy/values-prod.yaml
  - .env.example
---

# Development and deployment

## Tooling

- Node `^24` and npm `^12` (`engines` in `package.json`, `.nvmrc`).
- Install with `npm run setup`, which is `npm ci`. Install scripts are allow-listed under `allowScripts`.
- Pre-commit hooks (`prek`, from `@ministryofjustice/hmpps-precommit-hooks`) scan for secrets. Config is in `.pre-commit-config.yaml` and `.gitleaks/`.

## Commands

| Command | Purpose |
|---|---|
| `npm run start:dev` | esbuild watch build and run (reads `.env`, copied from `.env.example`) |
| `npm run build` | `node esbuild/esbuild`, which produces `dist/` |
| `npm start` | Run `dist/server.js` |
| `npm run lint`, `npm run typecheck` | ESLint and `tsc` for server, integration tests and assets |
| `npm test` | Jest unit tests |
| `npm run int-test` | Playwright tests (`integration_tests/`) |
| `npm run start-feature` | Run the app with `feature.env` against wiremock |

## Local environment

`docker compose up` starts `hmpps-auth` (port 9090), `hmpps-template-kotlin` (the Example API, port 8080) and the app (port 3000). To run only the dependencies, use `docker compose up --scale=app=0`. Log in as `AUTH_USER` (the password is in the README). Redis is off locally (`REDIS_ENABLED=false`). For integration tests, `docker-compose-test.yml` provides wiremock, and the stubs are in `integration_tests/mockApis/` for `hmppsAuth`, `tokenVerification` and `exampleApi`.

## CI/CD

`.github/workflows/pipeline.yml` reuses the shared `ministryofjustice/hmpps-github-actions` workflows (`@v2`):

1. `node_build`, then `node_unit_tests` and `node_integration_tests`, with `helm_lint` for dev, preprod and prod.
2. `docker_build` pushes to `ghcr.io` on `main` only, with an SBOM and a signed image.
3. `deploy_dev` runs on `main`. The `deploy_preprod` and `deploy_prod` jobs are commented out, so only dev is deployed automatically.

Other workflows cover CodeQL, Snyk, Veracode, an npm dependency audit and a manual `deploy_to_env.yml`.

## Environments

| Env | Host | Replicas |
|---|---|---|
| dev | `departments-dev.hmpps.service.justice.gov.uk` | 2 |
| preprod | `values-preprod.yaml` (not read here) | not determined |
| prod | `departments.hmpps.service.justice.gov.uk` | 4 (chart default) |

The ingress allowlist groups are `digital_staff_and_mojo` and `moj_cloud_platform`. Probes use `/ping`. Prometheus alerts use `generic-prometheus-alerts`. The helm chart has `PRODUCT_ID` `DPS144`.
