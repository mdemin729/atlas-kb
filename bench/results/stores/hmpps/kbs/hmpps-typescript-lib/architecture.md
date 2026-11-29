---
title: Architecture
summary: C4-style view of the npm-workspaces monorepo, covering the nine published @ministryofjustice packages, how they depend on each other and on HMPPS Auth, SQS and Azure, the design decisions, and the directory layout.
order: 10
sources:
  - package.json
  - README.md
  - .github/workflows/pipeline.yml
  - packages/rest-client/package.json
  - packages/auth-clients/package.json
  - packages/monitoring/package.json
  - packages/audit-client/package.json
  - packages/azure-telemetry/package.json
  - packages/rest-client/rollup.config.ts
  - packages/rest-client/tsconfig.json
  - jest.config.mjs
---

# Architecture

## What kind of system this is

`hmpps-typescript-lib` is a **library monorepo**. It contains nothing that is deployed. The root `package.json` (`@ministryofjustice/hmpps-typescript-lib`, `private: true`, version `0.0.0`) only defines npm workspaces. Each workspace under `packages/` is versioned and published to npmjs.com on its own. The consumers are HMPPS (His Majesty's Prison and Probation Service) Node.js/TypeScript services, especially those created from `hmpps-template-typescript`. The libraries run inside those services and call HMPPS platform services for them.

## Context view

```mermaid
flowchart LR
  dev["HMPPS developers"]
  subgraph lib["hmpps-typescript-lib (this repo)"]
    pkgs["9 @ministryofjustice/* npm packages"]
  end
  npm["npmjs.com registry"]
  ghrel["GitHub Releases"]
  svc["HMPPS TypeScript services<br/>(e.g. hmpps-template-typescript based UIs)"]
  auth["HMPPS Auth<br/>/oauth/token"]
  verify["HMPPS Token Verification API<br/>/token/verify"]
  sqs["AWS SQS audit queue<br/>read by HMPPS Audit API"]
  azure["Azure Application Insights"]
  redis["Redis (service-owned)"]
  apis["Downstream HMPPS APIs"]
  dev -->|"PR, tag, release"| lib
  lib -->|"npm publish"| npm
  lib -->|"tarballs"| ghrel
  npm -->|"npm install"| svc
  svc -->|"auth-clients"| auth
  svc -->|"auth-clients"| verify
  svc -->|"audit-client"| sqs
  svc -->|"azure-telemetry"| azure
  svc -->|"RedisTokenStore"| redis
  svc -->|"rest-client, monitoring health probes"| apis
```

All runtime arrows start at the consuming service. This repository supplies the code; the URLs, credentials and connection strings come from each service's configuration.

## Container / component view

The packages fall into two groups: **runtime libraries** that run in production services, and **developer tooling** used at build or commit time.

```mermaid
flowchart TD
  subgraph runtime["Runtime libraries (rollup-built CJS + ESM + d.ts)"]
    rest["hmpps-rest-client<br/>RestClient, asUser, asSystem"]
    authc["hmpps-auth-clients<br/>AuthenticationClient, VerificationClient, token stores"]
    mon["hmpps-monitoring<br/>health / info / ping handlers"]
    audit["hmpps-audit-client<br/>AuditService to SQS"]
    tele["hmpps-azure-telemetry<br/>OpenTelemetry to App Insights"]
  end
  subgraph tooling["Developer tooling"]
    eslint["eslint-config-hmpps<br/>flat config, no build"]
    hooks["hmpps-precommit-hooks<br/>prek + gitleaks scripts"]
    allow["hmpps-npm-script-allowlist<br/>install-script allowlist CLI"]
    fe["frontend-types<br/>ambient .d.ts"]
  end
  authc -->|"extends RestClient"| rest
  mon -->|"EndpointHealthComponent uses RestClient"| rest
  rest -.->|"structural AuthenticationClient interface"| authc
  eslint -.->|"lints (published 1.0.4)"| runtime
```

| Package | Directory | Version | Role | Page |
|---|---|---|---|---|
| `@ministryofjustice/hmpps-rest-client` | `packages/rest-client` | 2.3.0 | HTTP client base class | [rest-client](components/rest-client.md) |
| `@ministryofjustice/hmpps-auth-clients` | `packages/auth-clients` | 3.1.0 | HMPPS Auth token acquisition and verification | [auth-clients](components/auth-clients.md) |
| `@ministryofjustice/hmpps-monitoring` | `packages/monitoring` | 2.2.0 | Health/info/ping endpoints | [monitoring](components/monitoring.md) |
| `@ministryofjustice/hmpps-audit-client` | `packages/audit-client` | 2.2.0 | Audit events over SQS | [audit-client](components/audit-client.md) |
| `@ministryofjustice/hmpps-azure-telemetry` | `packages/azure-telemetry` | 2.0.0 | Tracing/logging to Azure | [azure-telemetry](components/azure-telemetry.md) |
| `@ministryofjustice/hmpps-npm-script-allowlist` | `packages/npm-script-allowlist` | 0.1.0 | Install-script allowlist | [npm-script-allowlist](components/npm-script-allowlist.md) |
| `@ministryofjustice/eslint-config-hmpps` | `packages/eslint-config-hmpps` | 2.0.0-alpha.3 | Shared lint rules | [developer tooling](components/developer-tooling.md) |
| `@ministryofjustice/hmpps-precommit-hooks` | `packages/precommit-hooks` | 3.1.0 | Git hook installer | [developer tooling](components/developer-tooling.md) |
| `@ministryofjustice/frontend-types` | `packages/frontend-types` | 2.1.0 | Browser type declarations | [developer tooling](components/developer-tooling.md) |

Internal dependencies are declared as semver ranges, e.g. auth-clients needs `^1.2.1 || ^2.0.0` of rest-client and monitoring needs `^2.1.0`. They are not `workspace:` links, so a published package resolves its siblings from npm. Inside the monorepo npm workspaces link them locally.

## Key design decisions

| Decision | Evidence | Why / consequence |
|---|---|---|
| One repo, independently versioned packages | `workspaces` in `package.json`. The publish job skips any `name@version` already on npm (`pipeline.yml`) | Teams can adopt packages one at a time. A release publishes only the packages whose version was bumped |
| Inheritance over composition for API clients | `AuthenticationClient extends RestClient`, `VerificationClient extends RestClient` | Services subclass `RestClient` per downstream API, and the auth clients use the same retry, error and agent behaviour |
| Structural interface to break a dependency cycle | `types/AuthenticationClient.ts` in rest-client | rest-client can obtain system tokens without depending on auth-clients, which depends on rest-client |
| Sanitised errors | `sanitiseError.ts` | Superagent errors include request headers (bearer tokens). Only the response side is kept, so errors are safe to log |
| Pluggable stores and components | `TokenStore`, `HealthComponent` interfaces | Services choose Redis or in-memory caching, and can add custom health checks |
| Pinned OpenTelemetry versions as peer dependencies | `azure-telemetry/package.json` | A single OpenTelemetry API instance in the host process. The root `overrides` pins `@opentelemetry/core` to `3.1.0` |
| Env-proxy awareness | `rest-client/src/main/proxySupport.ts`, `audit-client/src/main/helpers/proxySupport.ts` | Supports Node's `--use-env-proxy` / `NODE_USE_ENV_PROXY`. The AWS SDK needs an explicit `HttpsProxyAgent` |
| Fail-safe defaults | `VerificationClient` fails closed. `AuditClient` throws by default but can be configured not to. Telemetry shutdown is time-boxed | Each choice is documented on the component page |
| Self-installing tooling | `bin/*.sh` in monitoring, eslint-config-hmpps, precommit-hooks, npm-script-allowlist | `npx @ministryofjustice/<pkg>` migrates an existing template-based project |
| Node 22/24/26 support | `engines` in every package. CI matrix `[22, 24, 26]`. `.nvmrc` = `26` | Built on Node 26 and tested on all three |

## Directory layout

```text
/                      root workspace (private): scripts, shared jest/tsconfig/prettier, overrides
  .github/workflows/   pipeline.yml (lint, test, publish), CodeQL scans
  .gitleaks/           gitleaks config used by the root precommit:secrets script
  .husky/pre-commit    runs precommit:secrets and precommit:verify for this repo
  packages/<name>/
    src/main/          library source; index.ts is the single public entry point
    src/main/**.test.ts  co-located jest tests
    src/test/          shared test helpers (excluded from coverage)
    bin/               CLI / migration shell scripts (where present)
    rollup.config.ts   CJS + ESM bundles to dist/, then rolled-up dist/index.d.ts
    tsconfig.json      extends ../../tsconfig.json
    jest.config.mjs    re-uses root jest.config.mjs (90% coverage threshold)
    eslint.config.mjs  calls hmppsConfig()
```

Rollup marks every `dependencies` and `peerDependencies` entry as external (`rollup.config.ts:17`), so the bundles contain only the package's own code.

See [Development](development.md) for the build, CI and release process.
