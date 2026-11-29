---
title: hmpps-typescript-lib knowledge base
summary: npm-workspaces monorepo publishing nine @ministryofjustice packages for HMPPS Node.js services, covering REST and HMPPS Auth clients, health endpoints, SQS audit, Azure telemetry, lint and supply-chain tooling.
order: 0
sources:
  - README.md
  - package.json
  - .github/copilot-instructions.md
  - .github/workflows/pipeline.yml
---

# hmpps-typescript-lib knowledge base

`hmpps-typescript-lib` (`ministryofjustice/hmpps-typescript-lib`) is a set of shared TypeScript utilities for HMPPS (His Majesty's Prison and Probation Service) Node.js services. It is an **npm workspaces monorepo**. The root package `@ministryofjustice/hmpps-typescript-lib` is private and never installed. Each directory under `packages/` is a separately versioned package published to npmjs.com under the `@ministryofjustice` scope. Many of these packages are built into the `hmpps-template-typescript` project, so new services adopt them automatically.

The packages fall into two groups. The **runtime libraries** run inside consuming services: a superagent-based `RestClient`, clients for HMPPS Auth and the Token Verification API with Redis or in-memory token caching, Express `/health`, `/info` and `/ping` handlers, an audit client that writes HMPPS Audit events to AWS SQS, and an OpenTelemetry v3 set-up that exports to Azure Application Insights. The **developer tooling** covers a shared ESLint flat config, a prek/gitleaks pre-commit hook installer, an allowlist that blocks npm install scripts unless explicitly permitted, and ambient type declarations for GOV.UK/MoJ frontend components.

Nothing here is deployed. Every network call shown below is made from the consuming service, using URLs, credentials and connection strings from that service's configuration. CI (GitHub Actions) lints, tests on Node 22/24/26, and on a GitHub release publishes each package whose version is not yet on npm.

**Main technologies:** TypeScript 6, Node 22/24/26, npm workspaces, Rollup (CJS + ESM + rolled-up `.d.ts`), Jest + ts-jest + nock, ESLint 10 flat config, superagent/agentkeepalive, AWS SDK v3 (SQS), OpenTelemetry JS v3 with `@azure/monitor-opentelemetry-exporter`, Bash scripts for the CLIs.

## Context

```mermaid
flowchart LR
  subgraph repo["hmpps-typescript-lib"]
    runtime["Runtime libraries<br/>rest-client, auth-clients, monitoring,<br/>audit-client, azure-telemetry"]
    tooling["Tooling<br/>eslint-config-hmpps, precommit-hooks,<br/>npm-script-allowlist, frontend-types"]
  end
  npm["npmjs.com"]
  svc["HMPPS TypeScript services"]
  auth["HMPPS Auth and<br/>Token Verification API"]
  sqs["AWS SQS to HMPPS Audit API"]
  azure["Azure Application Insights"]
  apis["Downstream APIs"]
  repo -->|"publish"| npm
  npm -->|"install"| svc
  svc -->|"tokens"| auth
  svc -->|"audit events"| sqs
  svc -->|"traces and logs"| azure
  svc -->|"REST and health probes"| apis
```

## Pages

- [Architecture](architecture.md): C4-style view of the npm-workspaces monorepo, covering the nine published packages, how they depend on each other and on HMPPS Auth, SQS and Azure, the design decisions, and the directory layout.
- [Interfaces](interfaces.md): Everything crossing the repo boundary, covering published packages and CLIs, the HMPPS Auth, token verification, SQS audit and Azure endpoints called, runtime npm packages and required configuration.
- [rest-client](components/rest-client.md): Superagent-based RestClient base class with keepalive agents, retries, bearer-token resolution (asUser/asSystem), error sanitising and proxy support.
- [auth-clients](components/auth-clients.md): AuthenticationClient (client-credentials tokens from HMPPS Auth /oauth/token with caching), VerificationClient (/token/verify) and Redis/in-memory token stores.
- [audit-client](components/audit-client.md): Sends HMPPS Audit events as JSON messages to an AWS SQS queue, with an env-driven factory, page-view helper, proxy support and session-id guard.
- [azure-telemetry](components/azure-telemetry.md): OpenTelemetry v3 setup exporting traces and Bunyan logs to Azure Application Insights, with span filters/modifiers, provider hooks, user-metadata middleware and bounded shutdown.
- [monitoring](components/monitoring.md): Express handlers for /health, /info and /ping, the HealthComponent contract, EndpointHealthComponent for probing downstream APIs, and the hmpps-monitoring migration script.
- [npm-script-allowlist](components/npm-script-allowlist.md): Supply-chain guard that disables npm install scripts and runs only ALLOW-listed dependency lifecycle scripts from .allowed-scripts.mjs and package-lock.json.
- [Developer tooling packages](components/developer-tooling.md): eslint-config-hmpps flat config, the prek/gitleaks pre-commit hook installer, and ambient .d.ts types for GOV.UK/MoJ frontend and accessible-autocomplete.
- [Runtime flows](flows.md): Sequence diagrams for a system-token API call, token verification, sending an audit event, health aggregation, telemetry start-up/shutdown and the allowlisted install.
- [Development, CI and releases](development.md): Building, testing and linting the workspaces, shared jest/tsconfig/rollup conventions, the GitHub Actions pipeline, and the tag-and-release publishing process.
- [Glossary](glossary.md): HMPPS and project-specific terms such as HMPPS Auth, system vs user token, CRN, NOMIS caseload, audit subject types, activityId, prek and allowlist statuses.
