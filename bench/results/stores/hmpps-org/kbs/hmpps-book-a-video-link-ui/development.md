---
title: Development and deployment
summary: How to build, run, test and deploy the UI - npm scripts, environment variables, feature toggles, CI pipeline and Helm environments.
order: 40
sources:
  - package.json
  - README.md
  - server/config.ts
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-book-a-video-link-ui/values.yaml
---

# Development and deployment

## Tooling

Node ^24, npm ^11, TypeScript, esbuild (`esbuild/esbuild`), Jest (unit), Playwright + WireMock (integration), ESLint/Prettier.

| Command | Purpose |
|---|---|
| `npm run setup` | `npm ci` plus npm script allowlist |
| `npm run build` | esbuild bundle to `dist/` |
| `npm run start:dev` | Watch mode |
| `npm start` | Run `dist/server.js` piped through bunyan |
| `npm run lint`, `npm run typecheck` | Static checks |
| `npm test` | Jest with `TZ=utc` |
| `npm run start-feature` | Run against WireMock on port 9091 using `feature.env` |
| `npm run int-test` / `int-test-ui` | Playwright tests |

Local run: copy the `.env` example in `README.md` (points at DEV APIs; client ids/secrets from team members), start Redis with `docker-compose up -d`, then `npm run start:dev` (http://localhost:3000). Integration tests: `docker compose -f docker-compose-test.yml up`.

## Configuration

All config is in `server/config.ts`; values marked required-in-production throw if missing.

| Group | Variables |
|---|---|
| Downstream URLs | `HMPPS_AUTH_URL`, `HMPPS_AUTH_EXTERNAL_URL`, `MANAGE_USERS_API_URL`, `TOKEN_VERIFICATION_API_URL`, `BOOK_A_VIDEO_LINK_API_URL`, `PRISONER_SEARCH_API_URL` (+ `*_TIMEOUT_RESPONSE/DEADLINE`) |
| Credentials | `API_CLIENT_ID/SECRET` (user sign-in), `SYSTEM_CLIENT_ID/SECRET` (client credentials) |
| Session/Redis | `SESSION_SECRET`, `WEB_SESSION_TIMEOUT_IN_MINUTES`, `REDIS_ENABLED`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_AUTH_TOKEN`, `REDIS_TLS_ENABLED` |
| Audit | `AUDIT_ENABLED`, `AUDIT_SQS_QUEUE_URL`, `AUDIT_SQS_REGION`, `AUDIT_SERVICE_NAME` |
| Misc | `INGRESS_URL`, `ENVIRONMENT_NAME`, `FEEDBACK_URL`, `REPORT_A_FAULT_URL`, `DEFAULT_COURT_VIDEO_URL`, `APPLICATIONINSIGHTS_CONNECTION_STRING`, `TOKEN_VERIFICATION_ENABLED` |
| Maintenance | `MAINTENANCE_MODE`, `MAINTENANCE_START_DATETIME`, `MAINTENANCE_END_DATETIME` |

### Feature toggles

| Variable | Effect |
|---|---|
| `FEATURE_GREY_RELEASE_PRISONS` | Comma list of prisons enabled for room configuration but closed to court and probation bookings |
| `FEATURE_PROBATION_ONLY_PRISONS` | Only probation can book/view for these prisons |
| `FEATURE_COURT_ONLY_PRISONS` | Only courts can book/view |
| `FEATURE_SELECT_ALTERNATIVE_ROOMS` | Enables the alternative-rooms court page |
| `FEATURE_NOT_ALTERNATIVE_COURT_ROOM_PRISONS` | Prisons excluded from alternative-room selection |
| `FEATURE_ROOM_BLOCKING_WITH_TIMES` | Time-based room blocking |

In deployed environments they come from the Kubernetes secret `feature-toggles`.

## CI/CD

`.github/workflows/pipeline.yml`: node build → unit tests and Redis integration tests → helm lint (dev, preprod, prod) → on `main`: docker build to `ghcr.io/ministryofjustice/hmpps-book-a-video-link-ui` → deploy dev → preprod → prod (Slack notification on prod), using shared `ministryofjustice/hmpps-github-actions` workflows. Separate workflows run npm audit, Snyk and Veracode scans.

## Deployment

Helm chart in `helm_deploy/hmpps-book-a-video-link-ui` (generic-service), 4 replicas, port 3000, probes on `/ping`, IRSA service account `hmpps-book-a-video-link`, product id `DPS093`. Prod host `book-a-video-link.prison.service.justice.gov.uk`. Secrets come from namespace secrets: `hmpps-book-a-video-link-ui`, `elasticache-redis`, `sqs-hmpps-audit-secret`, `application-insights`, `maintenance`, `feature-toggles`.
