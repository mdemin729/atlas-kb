---
title: Architecture
summary: C4-style view of hmpps-manage-users-api - its callers, the four upstream identity systems, the layered per-source code structure, and the design decisions behind them.
order: 10
sources:
  - doc/architecture/decisions/0002-spilt-auth-and-prison-api.md
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/ManageUsersApi.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/config/AbstractWebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/UserService.kt
  - src/main/resources/application.yml
  - helm_deploy/hmpps-manage-users-api/values.yaml
  - helm_deploy/values-prod.yaml
---

# Architecture

`hmpps-manage-users-api` is a single Spring Boot (Kotlin) service. It owns very little data of its own: almost every request is translated into one or more calls to upstream identity systems, and the results are merged into a single API. The only data it stores is the state of bulk role-assignment jobs (see [Data model](data-model.md)).

## Context view

```mermaid
flowchart LR
  ui["hmpps-manage-users UI"]
  otherClients["Other HMPPS services<br/>(role checks, user lookups)"]
  subgraph system["hmpps-manage-users-api"]
    api["Spring Boot API<br/>(Kotlin, port 8080)"]
  end
  auth["HMPPS Auth<br/>(tokens, Azure users, allowlist, user search)"]
  ext["hmpps-external-users-api<br/>(external users, groups, roles)"]
  nomis["nomis-user-roles-api<br/>(NOMIS prison users, caseloads, roles)"]
  delius["hmpps-auth-and-delius<br/>(Delius probation users)"]
  notify["GOV.UK Notify"]
  db[("PostgreSQL<br/>bulk job state")]
  sqs[["AWS SQS<br/>bulk job queues + audit queue"]]
  ui -->|"REST + user JWT"| api
  otherClients -->|"REST + JWT"| api
  api -->|"JWKS, client credentials, REST"| auth
  api --> ext
  api --> nomis
  api --> delius
  api -->|"emails"| notify
  api --> db
  api <--> sqs
```

The UI named in the README (`hmpps-manage-users`) is the main client. Other HMPPS services also call it: `/users/search` and `/users/has-role` are rate limited at the ingress (`helm_deploy/hmpps-manage-users-api/values.yaml`), which suggests heavy machine-to-machine use. Which other services call it cannot be determined from this repository.

Upstream base URLs per environment come from Helm values (`helm_deploy/values-*.yaml`). In prod they are `http://hmpps-auth.hmpps-auth-prod.svc.cluster.local/auth`, `https://external-users-api.hmpps.service.justice.gov.uk`, `https://nomis-user-roles-api.prison.service.justice.gov.uk` and `https://hmpps-auth-and-delius.hmpps.service.justice.gov.uk`.

## Why the service exists

ADR 0002 (`doc/architecture/decisions/0002-spilt-auth-and-prison-api.md`) explains the split. HMPPS Auth needed to stop depending on direct access to the NOMIS Oracle database, and `prison-api` had become too large. User, role and password management for NOMIS moved to `nomis-user-roles-api`. User-management orchestration moved out of the UI and HMPPS Auth into this API. The API "will orchestrate the updates for this data", so the `hmpps-manage-users` UI does not need to know which system holds a user. Role creation is an example: `RolesService.createRole` writes to NOMIS when the role has a DPS admin type, and always writes to the external-users service (`service/RolesService.kt`).

## Container / component view

```mermaid
flowchart TD
  subgraph web["resource/ (REST controllers)"]
    generic["UserController, UserSearchController,<br/>RolesController, UserAllowlistController,<br/>NotificationBannerController"]
    extCtl["resource/external<br/>/externalusers, /groups, /email-domains"]
    prisonCtl["resource/prison<br/>/prisonusers, /linkedprisonusers"]
    bulkCtl["resource/bulkjob<br/>/bulk-jobs"]
  end
  subgraph svc["service/"]
    aggSvc["UserService, RolesService,<br/>UserSearchService (aggregate)"]
    extSvc["service/external"]
    prisonSvc["service/prison"]
    bulkSvc["service/bulkjob"]
  end
  subgraph adapters["adapter/"]
    authA["adapter/auth"]
    extA["adapter/external"]
    nomisA["adapter/nomis"]
    deliusA["adapter/delius"]
    emailA["adapter/email (Notify)"]
  end
  events["event/ SQS publishers + listeners"]
  sched["scheduled/BulkUserJobReconciler"]
  repo["repository/ JPA"]
  generic --> aggSvc
  extCtl --> extSvc
  prisonCtl --> prisonSvc
  bulkCtl --> bulkSvc
  aggSvc --> authA & extA & nomisA & deliusA
  extSvc --> extA & authA & emailA
  prisonSvc --> nomisA & authA & emailA & extA
  bulkSvc --> repo & events & prisonSvc
  sched --> bulkSvc
```

| Component | Responsibility | Page |
|---|---|---|
| `resource/` | REST controllers with `@PreAuthorize` role checks and Swagger annotations | [Interfaces](interfaces.md) |
| `service/` (top level) | Combines results from all sources (`UserService`, `RolesService`, `UserSearchService`) | [User and role orchestration](components/user-and-role-orchestration.md) |
| `service/external`, `service/prison`, `service/auth` | Logic for one source: external users, NOMIS prison users, the HMPPS Auth allowlist | [User and role orchestration](components/user-and-role-orchestration.md) |
| `adapter/*` + `config/*WebClientConfiguration` | Outbound `WebClient` clients, one package per upstream, with token propagation and retries | [Upstream adapters](components/upstream-adapters.md) |
| `service/bulkjob`, `event/`, `scheduled/`, `repository/` | Asynchronous bulk role assignment to NOMIS users | [Bulk role jobs](components/bulk-role-jobs.md) |
| `health/` | `HealthPingCheck` per upstream (`DeliusApiHealthCheck`, `NomisApiHealthCheck`, `ExternalUsersApiHealthCheck`, `HmppsAuthHealthCheck`) | [Development](development.md) |
| `utils/` | `UserContextFilter` stores the inbound `Authorization` header in `UserContext` so it can be passed on; `UserMdcFilter` adds the user to the logging MDC | [Upstream adapters](components/upstream-adapters.md) |

## Key design decisions

- **Per-source layering.** Users come from four sources, modelled by `AuthSource` (`model/AuthSource.kt`): `auth` (external users), `nomis` (DPS/prison), `delius` (probation), `azuread`, plus `none`. Controllers, services and adapters are split into packages by source. Several classes share a name across packages (`UserService`, `UserApiService`, `RolesApiService`), and the Spring bean names tell them apart (`"PrisonUserService"`, `"ExternalUserService"`, `"nomisUserApiService"`, `"externalRolesApiService"`). Check the package before editing.
- **Lookup order across sources.** Where the source is not known, generic lookups try the sources in a fixed order: external users, then NOMIS, then Azure (via HMPPS Auth), then Delius (`service/UserService.kt:57`). The adapters skip calls that cannot match: NOMIS and Delius are not called for usernames that contain `@`, and Azure is only called for usernames that are UUIDs.
- **Two kinds of outbound token.** Each upstream has a "service" `WebClient` that uses an OAuth2 client-credentials token, and most also have a "user" `WebClient` that forwards the caller's own bearer token. Using the caller's token means the upstream system applies its own authorisation, for example group-manager restrictions. Which client a call uses is chosen per call in the adapters. See [Upstream adapters](components/upstream-adapters.md).
- **Stateless request handling, stateful bulk jobs.** Bulk role assignment uses SQS queues plus a Postgres-backed state machine, so large CSV uploads return `202 Accepted` at once and run at a controlled rate (Guava `RateLimiter`). A scheduled reconciler (`@EnableScheduling` in `ManageUsersApi.kt`) recovers items that get stuck.
- **Blocking calls on WebClient.** The service is Spring MVC (servlet), but outbound calls use the reactive `WebClient` and call `.block()` (`adapter/WebClientUtils.kt`). Only GET helpers retry, and only on connect or read timeouts.

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/` | Application code, packages as above |
| `src/main/resources/application*.yml` | Base config and the `dev`, `local-docker`, `delius`, `nomis`, `external-users` profiles |
| `src/main/resources/db/migration` | Flyway migrations for the bulk-job tables |
| `src/test/kotlin/...` | Unit tests that mirror the main packages, plus `integration/` tests that use WireMock mock servers |
| `helm_deploy/` | Helm chart (`generic-service`) and per-environment values (dev, stage, preprod, prod) |
| `doc/architecture/decisions` | ADRs |
| `scripts/sync-user-emails` | One-off bash scripts that bulk-update NOMIS emails through `nomis-user-roles-api` |
| `wiremock/mappings/delius.json` | Delius mock used by `docker-compose-full.yml` |
