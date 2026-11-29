---
title: Interfaces
summary: Everything crossing the repo boundary, covering the nine published npm packages and their CLIs, the HMPPS Auth, token verification, SQS audit and Azure endpoints the libraries call, the runtime npm packages, and the configuration they need.
order: 20
sources:
  - package.json
  - .github/workflows/pipeline.yml
  - packages/rest-client/package.json
  - packages/rest-client/src/main/index.ts
  - packages/rest-client/src/main/proxySupport.ts
  - packages/auth-clients/package.json
  - packages/auth-clients/src/main/AuthenticationClient.ts
  - packages/auth-clients/src/main/VerificationClient.ts
  - packages/auth-clients/src/main/tokenStores/RedisTokenStore.ts
  - packages/audit-client/package.json
  - packages/audit-client/src/main/AuditClient.ts
  - packages/audit-client/src/main/AuditServiceFactory.ts
  - packages/azure-telemetry/package.json
  - packages/azure-telemetry/src/main/TelemetryInitialiser.ts
  - packages/monitoring/package.json
  - packages/monitoring/src/main/MonitoringMiddleware.ts
  - packages/npm-script-allowlist/package.json
  - packages/npm-script-allowlist/src/main/fetch-package-info.ts
  - packages/npm-script-allowlist/src/main/environment-verifier.ts
  - packages/eslint-config-hmpps/package.json
  - packages/precommit-hooks/package.json
  - packages/precommit-hooks/default-hooks.yaml
  - packages/precommit-hooks/bin/prepare.sh
  - packages/frontend-types/package.json
provides:
  - kind: package
    name: "@ministryofjustice/hmpps-rest-client"
    note: RestClient base class, asUser/asSystem, SanitisedError
  - kind: package
    name: "@ministryofjustice/hmpps-auth-clients"
    note: AuthenticationClient, VerificationClient, Redis/in-memory token stores
  - kind: package
    name: "@ministryofjustice/hmpps-monitoring"
    note: Express health/info/ping handlers and EndpointHealthComponent
  - kind: package
    name: "@ministryofjustice/hmpps-audit-client"
    note: Sends HMPPS Audit events to SQS
  - kind: package
    name: "@ministryofjustice/hmpps-azure-telemetry"
    note: OpenTelemetry v3 setup exporting to Azure Application Insights
  - kind: package
    name: "@ministryofjustice/hmpps-npm-script-allowlist"
    note: Allowlist runner for npm install scripts
  - kind: package
    name: "@ministryofjustice/eslint-config-hmpps"
    note: Shared ESLint flat config (dist-tag alpha for 2.0.0-alpha.3)
  - kind: package
    name: "@ministryofjustice/hmpps-precommit-hooks"
    note: prek + gitleaks pre-commit hook installer
  - kind: package
    name: "@ministryofjustice/frontend-types"
    note: Ambient types for govuk-frontend, @ministryofjustice/frontend, accessible-autocomplete
  - kind: cli
    name: "hmpps-monitoring"
    note: Migrates a template project to hmpps-monitoring
  - kind: cli
    name: "eslint-config-hmpps"
    note: Migrates a project to the shared ESLint flat config
  - kind: cli
    name: "hmpps-npm-script-allowlist"
    note: One-time set-up of the script allowlist
  - kind: cli
    name: "hmpps-npm-script-run-allowlist"
    note: Runs allowed install scripts (used by npm run setup)
  - kind: cli
    name: "hmpps-precommit-hooks"
    note: One-time set-up of prek hooks
  - kind: cli
    name: "hmpps-precommit-hooks-prepare"
    note: npm prepare hook that installs prek hooks
  - kind: cli
    name: "test-secret-protection"
    note: Attempts to commit a fake secret to test gitleaks
consumes:
  - kind: http-endpoint
    name: "POST /oauth/token"
    note: HMPPS Auth client_credentials grant (AuthenticationClient)
  - kind: http-endpoint
    name: "POST /token/verify"
    note: HMPPS Token Verification API (VerificationClient)
  - kind: service
    name: "HMPPS Auth API"
    note: RestClient name used by AuthenticationClient
  - kind: service
    name: "HMPPS Token Verification API"
    note: RestClient name used by VerificationClient
  - kind: service
    name: "HMPPS Audit API"
    note: Reached indirectly via the SQS queue at AUDIT_SQS_QUEUE_URL
  - kind: service
    name: "Azure Application Insights"
    note: Trace and log export via connection string
  - kind: datastore
    name: "systemToken"
    note: Redis key prefix used by RedisTokenStore (systemToken:{username})
  - kind: service
    name: "https://github.com/ministryofjustice/devsecops-hooks"
    note: pre-commit hook repo (rev v2.0.2) referenced by default-hooks.yaml
  - kind: package
    name: "superagent"
  - kind: package
    name: "agentkeepalive"
  - kind: package
    name: "@ministryofjustice/hmpps-rest-client"
    note: Used by auth-clients and monitoring
  - kind: package
    name: "@aws-sdk/client-sqs"
  - kind: package
    name: "@smithy/node-http-handler"
  - kind: package
    name: "https-proxy-agent"
  - kind: package
    name: "proxy-from-env"
  - kind: package
    name: "@azure/monitor-opentelemetry-exporter"
  - kind: package
    name: "@opentelemetry/api"
  - kind: package
    name: "@opentelemetry/context-async-hooks"
  - kind: package
    name: "@opentelemetry/core"
  - kind: package
    name: "@opentelemetry/instrumentation"
  - kind: package
    name: "@opentelemetry/instrumentation-bunyan"
  - kind: package
    name: "@opentelemetry/instrumentation-express"
  - kind: package
    name: "@opentelemetry/instrumentation-http"
  - kind: package
    name: "@opentelemetry/resources"
  - kind: package
    name: "@opentelemetry/sdk-logs"
  - kind: package
    name: "@opentelemetry/sdk-trace"
  - kind: package
    name: "@opentelemetry/semantic-conventions"
  - kind: package
    name: "@npmcli/run-script"
  - kind: package
    name: "semver"
  - kind: package
    name: "eslint"
  - kind: package
    name: "@eslint/js"
  - kind: package
    name: "@stylistic/eslint-plugin"
  - kind: package
    name: "@typescript-eslint/eslint-plugin"
  - kind: package
    name: "@typescript-eslint/parser"
  - kind: package
    name: "eslint-config-prettier"
  - kind: package
    name: "eslint-import-resolver-node"
  - kind: package
    name: "eslint-import-resolver-typescript"
  - kind: package
    name: "eslint-plugin-cypress"
  - kind: package
    name: "eslint-plugin-import-x"
  - kind: package
    name: "eslint-plugin-n"
  - kind: package
    name: "eslint-plugin-no-only-tests"
  - kind: package
    name: "eslint-plugin-prettier"
  - kind: package
    name: "prettier"
  - kind: package
    name: "globals"
  - kind: package
    name: "govuk-frontend"
    note: Optional peer of frontend-types
  - kind: package
    name: "@ministryofjustice/frontend"
    note: Optional peer of frontend-types
  - kind: package
    name: "accessible-autocomplete"
    note: Optional peer of frontend-types
---

# Interfaces

This repository publishes libraries and deploys nothing. Its "provided" interfaces are therefore npm packages and the CLI commands they install. Its "consumed" interfaces are the platform services and endpoints the libraries call **from inside a consuming service**, the npm packages they import at run time, and the configuration the consuming service must supply.

## Provides

### Packages

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `@ministryofjustice/hmpps-rest-client` | v2.3.0. Exports `RestClient`, `asUser`, `asSystem`, `ApiConfig`, `AgentConfig`, `AgentOptions`, `AuthOptions`, `SanitisedError`, `AuthenticationClient` (type) | `packages/rest-client/package.json`, `packages/rest-client/src/main/index.ts` |
| package | `@ministryofjustice/hmpps-auth-clients` | v3.1.0. Exports `AuthenticationClient`, `VerificationClient`, `RedisTokenStore`, `InMemoryTokenStore` and the types `AuthConfig`, `VerifyConfig`, `TokenStore`, `AuthenticatedRequest` | `packages/auth-clients/src/main/index.ts` |
| package | `@ministryofjustice/hmpps-monitoring` | v2.2.0. Exports `monitoringMiddleware`, `endpointHealthComponent` and the types `HealthComponent`, `ComponentHealthResult`, `EndpointHealthComponentOptions` | `packages/monitoring/src/main/index.ts` |
| package | `@ministryofjustice/hmpps-audit-client` | v2.2.0. Exports `AuditClient`, `AuditService`, `AuditServiceFactory`, `isProxyEnabled`, `createProxyRequestHandler` and types | `packages/audit-client/src/main/index.ts` |
| package | `@ministryofjustice/hmpps-azure-telemetry` | v2.0.0. Exports `initialiseTelemetry`, `flushTelemetry`, `defaultInstrumentations`, `trace`, `telemetry`, `telemetryMiddleware`, `populateOperationNameLogHook`, `SpanKind` and types | `packages/azure-telemetry/src/main/index.ts` |
| package | `@ministryofjustice/hmpps-npm-script-allowlist` | v0.1.0. Exports `configureAllowedScripts`, `Config` and `run` | `packages/npm-script-allowlist/src/main/index.ts` |
| package | `@ministryofjustice/eslint-config-hmpps` | v2.0.0-alpha.3, dist-tag `alpha`. The default export `hmppsConfig(options)` returns a flat config | `packages/eslint-config-hmpps/package.json`, `packages/eslint-config-hmpps/index.mjs` |
| package | `@ministryofjustice/hmpps-precommit-hooks` | v3.1.0. Ships shell scripts, `config.toml` and `default-hooks.yaml` | `packages/precommit-hooks/package.json` |
| package | `@ministryofjustice/frontend-types` | v2.1.0. Types-only `dist/index.d.ts` declaring the modules `govuk-frontend`, `@ministryofjustice/frontend` and `accessible-autocomplete` | `packages/frontend-types/package.json`, `packages/frontend-types/src/@types/` |

All packages are published to `https://registry.npmjs.org` under scope `@ministryofjustice`. The tarballs are also attached to the GitHub release (`.github/workflows/pipeline.yml`).

### CLI commands

| Kind | Name | Details | Evidence |
|---|---|---|---|
| cli | `hmpps-monitoring` | `bin/migrate.sh`: migrates template health checks to the library | `packages/monitoring/package.json` |
| cli | `eslint-config-hmpps` | `bin/migrate.sh`: migrates to the flat config | `packages/eslint-config-hmpps/package.json` |
| cli | `hmpps-npm-script-allowlist` | `bin/init.sh`: one-time set-up (`.npmrc`, `.allowed-scripts.mjs`, `setup` script) | `packages/npm-script-allowlist/package.json` |
| cli | `hmpps-npm-script-run-allowlist` | `bin/hmpps-allow-scripts`: verifies the environment and runs allowed scripts | `packages/npm-script-allowlist/package.json` |
| cli | `hmpps-precommit-hooks` | `bin/init.sh`: one-time hook set-up | `packages/precommit-hooks/package.json` |
| cli | `hmpps-precommit-hooks-prepare` | `bin/prepare.sh`: `prepare` hook that installs prek and runs `prek install` | `packages/precommit-hooks/package.json` |
| cli | `test-secret-protection` | `bin/test.sh`: commits a fake key to test gitleaks | `packages/precommit-hooks/package.json` |

### HTTP handlers (mounted by consumers)

The monitoring package serves no HTTP itself. It provides Express handlers that consuming services conventionally mount at these paths:

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint (handler) | `GET /health` | 200 when `UP`, 500 when any component is `DOWN`. Body includes components, build and uptime | `packages/monitoring/src/main/MonitoringMiddleware.ts:35` |
| http-endpoint (handler) | `GET /info` | Git branch, build artifact/version/name, `productId`, uptime, additional fields | `packages/monitoring/src/main/MonitoringMiddleware.ts:53` |
| http-endpoint (handler) | `GET /ping` | `{ status: 'UP' }` | `packages/monitoring/src/main/MonitoringMiddleware.ts:66` |

### Messages produced

| Kind | Name | Details | Evidence |
|---|---|---|---|
| topic (SQS message) | HMPPS Audit message | JSON with `what`, `who`, `when`, `service`, `subjectId`, `subjectType`, `correlationId`, `activityId` and `details` (a JSON string), sent to the queue at the configured `queueUrl`. The queue name is not fixed in code | `packages/audit-client/src/main/types/SqsMessage.ts`, `packages/audit-client/src/main/AuditClient.ts:161` |

## Consumes

### Services and endpoints (called from the consuming service at run time)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /oauth/token` | HMPPS Auth. Basic auth with the client ID and secret, form body `grant_type=client_credentials[&username=]` | `packages/auth-clients/src/main/AuthenticationClient.ts:66` |
| http-endpoint | `POST /token/verify` | HMPPS Token Verification API. The user's bearer token, no body. Response `{ active }` | `packages/auth-clients/src/main/VerificationClient.ts:60` |
| service | `HMPPS Auth API` | Base URL from `AuthConfig.url` | `packages/auth-clients/src/main/AuthenticationClient.ts:39` |
| service | `HMPPS Token Verification API` | Base URL from `VerifyConfig.url`. Skipped when `enabled` is false | `packages/auth-clients/src/main/VerificationClient.ts:38` |
| service | `HMPPS Audit API` | Not called directly. Audit messages go to AWS SQS (`SendMessageCommand`) | `packages/audit-client/package.json`, `packages/audit-client/src/main/AuditClient.ts` |
| service | AWS SQS | Queue URL from `AUDIT_SQS_QUEUE_URL`. Region from `AUDIT_SQS_REGION` (default `eu-west-2`). The local default is LocalStack `http://localhost:4566/000000000000/mainQueue` | `packages/audit-client/src/main/AuditServiceFactory.ts:45` |
| service | `Azure Application Insights` | `AzureMonitorTraceExporter` and `AzureMonitorLogExporter`, configured by `connectionString` | `packages/azure-telemetry/src/main/TelemetryInitialiser.ts:137` |
| datastore | Redis keys `systemToken:{key}` | `SET ... EX` and `GET` via a service-supplied `redis` client. The prefix is configurable | `packages/auth-clients/src/main/tokenStores/RedisTokenStore.ts:66` |
| http-endpoint | `GET {url}{healthPath}` of any downstream API | Health probe by `EndpointHealthComponent`. The paths come from service config | `packages/monitoring/src/main/components/EndpointHealthComponent.ts:87` |
| service | npm registry (`npm show`) | `npm show <pkg>@<version> --json` for packages that are not yet configured | `packages/npm-script-allowlist/src/main/fetch-package-info.ts:21` |
| service | `https://github.com/ministryofjustice/devsecops-hooks` | pre-commit `baseline` hook (gitleaks), `rev: v2.0.2` | `packages/precommit-hooks/default-hooks.yaml` |
| other | Homebrew `prek` | `brew install prek` during `prepare` | `packages/precommit-hooks/bin/prepare.sh:46` |

### Runtime npm packages

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `superagent`, `agentkeepalive` | rest-client dependencies. `agentkeepalive` `4.x` is also a peer of monitoring | `packages/rest-client/package.json`, `packages/monitoring/package.json` |
| package | `@ministryofjustice/hmpps-rest-client` | Used by auth-clients (`^1.2.1 \|\| ^2.0.0`) and monitoring (`^2.1.0`) | `packages/auth-clients/package.json`, `packages/monitoring/package.json` |
| package | `@aws-sdk/client-sqs`, `@smithy/node-http-handler`, `https-proxy-agent`, `proxy-from-env` | audit-client dependencies | `packages/audit-client/package.json` |
| package | `@azure/monitor-opentelemetry-exporter` `1.0.0-beta.32`; `@opentelemetry/api` `1.10.0`; `@opentelemetry/context-async-hooks`, `core`, `resources`, `sdk-logs`, `sdk-trace` `3.1.0`; `@opentelemetry/instrumentation`, `instrumentation-http` `0.301.0`; `instrumentation-bunyan` `0.70.0`; `instrumentation-express` `0.73.0`; `semantic-conventions` `1.44.0` | Exact-pinned peer dependencies of azure-telemetry | `packages/azure-telemetry/package.json` |
| package | `@npmcli/run-script`, `semver` | npm-script-allowlist dependencies | `packages/npm-script-allowlist/package.json` |
| package | `eslint`, `@eslint/js`, `@stylistic/eslint-plugin`, `@typescript-eslint/eslint-plugin`, `@typescript-eslint/parser`, `eslint-config-prettier`, `eslint-import-resolver-node`, `eslint-import-resolver-typescript`, `eslint-plugin-cypress`, `eslint-plugin-import-x`, `eslint-plugin-n`, `eslint-plugin-no-only-tests`, `eslint-plugin-prettier`, `prettier`, `globals` | eslint-config-hmpps dependencies | `packages/eslint-config-hmpps/package.json` |
| package | `govuk-frontend`, `@ministryofjustice/frontend`, `accessible-autocomplete` | Optional peers of frontend-types | `packages/frontend-types/package.json` |
| package (type-only) | `redis`, `bunyan`, `express` | Only their types are imported. The consuming service supplies the Redis client, the logger and the Express app | `packages/auth-clients/src/main/types/RedisClient.ts`, `packages/rest-client/src/main/RestClient.ts:5` |

### Configuration read from the environment

| Name | Read by | Purpose | Evidence |
|---|---|---|---|
| `AUDIT_ENABLED`, `AUDIT_SQS_REGION`, `AUDIT_SQS_QUEUE_URL`, `AUDIT_SERVICE_NAME` | `AuditServiceFactory.configureFromEnv` | Audit configuration. The last three are required when `NODE_ENV=production` | `packages/audit-client/src/main/AuditServiceFactory.ts` |
| `NODE_ENV` | audit-client | Production strictness | `packages/audit-client/src/main/AuditServiceFactory.ts:11` |
| `NODE_USE_ENV_PROXY`, `NODE_OPTIONS`, `HTTP_PROXY`/`http_proxy`, `HTTPS_PROXY`/`https_proxy`, `NO_PROXY`/`no_proxy` | rest-client, audit-client | Proxy detection and routing | `packages/rest-client/src/main/proxySupport.ts`, `packages/audit-client/src/main/helpers/proxySupport.ts` |
| `NPM_SCRIPT_ALLOWLIST_VERIFICATION_DISABLED` | npm-script-allowlist | Skip environment verification | `packages/npm-script-allowlist/src/main/environment-verifier.ts:19` |
| `CI`, `SKIP_PRECOMMIT_INIT` | precommit-hooks `prepare.sh` | Skip hook installation | `packages/precommit-hooks/bin/prepare.sh:20` |

These values are passed in by the consuming service rather than read by the libraries: the HMPPS Auth `systemClientId`/`systemClientSecret`, API URLs and timeouts, and the Azure `connectionString`. The README examples use `APPLICATIONINSIGHTS_CONNECTION_STRING` and `BUILD_NUMBER` for the last.

### Build and release dependencies of this repository

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | npmjs.com (`https://registry.npmjs.org`) | `npm publish` with `id-token: write` permission | `.github/workflows/pipeline.yml` |
| service | GitHub Releases | `gh release upload` of the `npm pack` tarballs | `.github/workflows/pipeline.yml` |
| service | `ministryofjustice/hmpps-github-actions` | Reusable CodeQL workflow `security_codeql.yml@v2` | `.github/workflows/security_codeql_scan.yml` |
