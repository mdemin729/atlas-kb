---
title: Containers
summary: C4 level 2 - the six deployable services and three shared libraries of HMPPS user management, how they are grouped, and every relationship between them with mechanism and confidence.
order: 20
sources:
  - hmpps-manage-users/architecture.md
  - hmpps-manage-users/interfaces.md
  - hmpps-manage-users-api/architecture.md
  - hmpps-manage-users-api/interfaces.md
  - hmpps-manage-users-api/components/upstream-adapters.md
  - hmpps-manage-users-api/development.md
  - hmpps-external-users-api/architecture.md
  - hmpps-external-users-api/interfaces.md
  - nomis-user-roles-api/architecture.md
  - nomis-user-roles-api/interfaces.md
  - nomis-user-roles-api/development.md
  - token-verification-api/architecture.md
  - token-verification-api/interfaces.md
  - hmpps-audit-api/architecture.md
  - hmpps-audit-api/interfaces.md
  - hmpps-audit-api/glossary.md
  - hmpps-kotlin-lib/interfaces.md
  - hmpps-spring-boot-sqs/interfaces.md
  - hmpps-typescript-lib/interfaces.md
---

# Containers

The system is made up of nine source repositories: six deployable services and three libraries. Each is described in its own knowledge base. This page shows how they fit together. The contracts behind each arrow are on [Integration](integration.md).

## Groups

The grouping below follows responsibilities that the sources state. The Helm `productId` backs it up: five of the six services use `DPS017`, and `hmpps-audit-api` uses `DPS018` ([hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md), [hmpps-manage-users-api › Development](../hmpps-manage-users-api/development.md), [hmpps-external-users-api › Interfaces](../hmpps-external-users-api/interfaces.md), [nomis-user-roles-api › Development](../nomis-user-roles-api/development.md), [token-verification-api › Interfaces](../token-verification-api/interfaces.md), [hmpps-audit-api › Glossary](../hmpps-audit-api/glossary.md)). The sources do not say which teams own the repositories.

| Group | Part | Kind | Responsibility | Knowledge base |
|---|---|---|---|---|
| Administration front end | `hmpps-manage-users` | Node/Express + Nunjucks web app | Admin UI for HMPPS Auth accounts. It has no database, keeps sessions in Redis, forwards the user's token on every call to `hmpps-manage-users-api`, and writes audit events to SQS | [hmpps-manage-users](../hmpps-manage-users/index.md) |
| User-management APIs | `hmpps-manage-users-api` | Kotlin/Spring Boot MVC | Orchestration API across external users, NOMIS, Delius and Azure users (via HMPPS Auth). Runs bulk role jobs on Postgres and SQS | [hmpps-manage-users-api](../hmpps-manage-users-api/index.md) |
| User-management APIs | `hmpps-external-users-api` | Kotlin/Spring WebFlux | System of record for external (`auth`-source) users, groups, roles and email domains, held directly in `auth-db` | [hmpps-external-users-api](../hmpps-external-users-api/index.md) |
| User-management APIs | `nomis-user-roles-api` | Kotlin/Spring Boot MVC | System of record for NOMIS staff accounts, caseloads and roles, held directly in the NOMIS Oracle DB | [nomis-user-roles-api](../nomis-user-roles-api/index.md) |
| Platform services | `token-verification-api` | Kotlin/Spring Boot | Redis allow-list of the JWT ids issued by HMPPS Auth. Answers `POST /token/verify` | [token-verification-api](../token-verification-api/index.md) |
| Platform services | `hmpps-audit-api` | Kotlin/Spring Boot | Consumes audit events from SQS, stores them in Postgres (and optionally as Parquet in S3) and serves search APIs | [hmpps-audit-api](../hmpps-audit-api/index.md) |
| Shared libraries | `hmpps-kotlin-lib` | Maven starter | JWT resource server, HMPPS Auth web clients, health ping, client tracking, SAR endpoints | [hmpps-kotlin-lib](../hmpps-kotlin-lib/index.md) |
| Shared libraries | `hmpps-spring-boot-sqs` | Maven starter | SQS/SNS clients, listeners, `HmppsAuditService`, `/queue-admin` DLQ endpoints | [hmpps-spring-boot-sqs](../hmpps-spring-boot-sqs/index.md) |
| Shared libraries | `hmpps-typescript-lib` | npm packages | REST client, HMPPS Auth and token-verification clients, health endpoints, SQS audit client, Azure telemetry, tooling | [hmpps-typescript-lib](../hmpps-typescript-lib/index.md) |

## Runtime relationships

```mermaid
flowchart LR
  admin["Administrator browser"]
  subgraph frontend["Administration front end"]
    ui["hmpps-manage-users"]
  end
  subgraph userApis["User-management APIs"]
    mua["hmpps-manage-users-api"]
    ext["hmpps-external-users-api"]
    nura["nomis-user-roles-api"]
  end
  subgraph platform["Platform services"]
    tva["token-verification-api"]
    auditq[["HMPPS audit SQS queue"]]
    audit["hmpps-audit-api"]
  end
  auth["HMPPS Auth"]
  authdb[("auth-db")]
  nomisdb[("NOMIS Oracle")]
  admin -->|"HTTPS"| ui
  ui -->|"REST, user token"| mua
  ui -->|"POST /token/verify, DELETE /token/self"| tva
  ui -.->|"audit events"| auditq
  mua -->|"REST, user/service token"| ext
  mua -->|"REST, user/service/system token"| nura
  mua -.->|"BULK_USER_ROLES_* events"| auditq
  ext -.->|"ADD_ROLE events"| auditq
  auditq -.->|"SqsListener"| audit
  ext -->|"R2DBC"| authdb
  nura -->|"JDBC"| nomisdb
  auth -->|"register / revoke tokens"| tva
  mua -->|"/api/*, tokens"| auth
```

Dashed arrows are relationships marked "inferred" in the table below. The sources do not join the audit queue end to end: producers and consumer take the queue name from different Kubernetes secrets (see [Integration › Audit queue](integration.md#audit-queue)). Every service also validates JWTs against the HMPPS Auth JWKS. Those arrows are left out to keep the diagram readable.

## Shared libraries

```mermaid
flowchart TD
  subgraph libs["Shared libraries"]
    klib["hmpps-kotlin-lib<br/>hmpps-kotlin-spring-boot-starter"]
    sqslib["hmpps-spring-boot-sqs<br/>hmpps-sqs-spring-boot-starter"]
    tslib["hmpps-typescript-lib<br/>@ministryofjustice/*"]
  end
  ui["hmpps-manage-users"]
  mua["hmpps-manage-users-api"]
  ext["hmpps-external-users-api"]
  nura["nomis-user-roles-api"]
  audit["hmpps-audit-api"]
  tva["token-verification-api"]
  tslib -->|"rest-client, auth-clients, audit-client,<br/>monitoring, azure-telemetry"| ui
  klib --> mua
  klib --> nura
  klib --> audit
  sqslib --> mua
  sqslib --> ext
  sqslib --> audit
```

`token-verification-api` uses neither Kotlin starter. It builds on the HMPPS Gradle plugin `uk.gov.justice.hmpps.gradle-spring-boot` and has its own `ResourceServerConfiguration` ([token-verification-api › Interfaces](../token-verification-api/interfaces.md)). `hmpps-external-users-api` lists `hmpps-sqs-spring-boot-starter` but not `hmpps-kotlin-spring-boot-starter`, and it has its own `ResourceServerConfiguration` and `AuthAwareTokenConverter` ([hmpps-external-users-api › Architecture](../hmpps-external-users-api/architecture.md)).

## Relationship table

| # | Relationship | From | To | Mechanism | Confidence | Evidence |
|---|---|---|---|---|---|---|
| 1 | All user, role, group, domain, allow-list, banner and bulk-job data | `hmpps-manage-users` | `hmpps-manage-users-api` | REST over `MANAGE_USERS_API_URL`, the user's own token (`asUser`) | confirmed | [hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md), [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md) |
| 2 | Per-request token check and self-revocation on switch-account | `hmpps-manage-users` | `token-verification-api` | `VerificationClient` → `POST /token/verify`; `DELETE /token/self` | confirmed | [hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md), [token-verification-api › Interfaces](../token-verification-api/interfaces.md), [hmpps-typescript-lib › Interfaces](../hmpps-typescript-lib/interfaces.md) |
| 3 | Health aggregation | `hmpps-manage-users` | `hmpps-manage-users-api`, `token-verification-api` | `GET /health/ping` | confirmed | [hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md) |
| 4 | Page-view, mutation, search and download audit | `hmpps-manage-users` | `hmpps-audit-api` | SQS message via `hmpps-audit-client` to `AUDIT_SQS_QUEUE_URL` | inferred | The UI KB infers the consumer from `docker-compose.yml` ([hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md)) |
| 5 | External users, groups, roles, email domains, email-domain validation | `hmpps-manage-users-api` | `hmpps-external-users-api` | REST over `EXTERNAL_USERS_ENDPOINT_URL`, service or user token | confirmed | [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md), [hmpps-external-users-api › Interfaces](../hmpps-external-users-api/interfaces.md) |
| 6 | NOMIS users, caseloads, roles, account lifecycle | `hmpps-manage-users-api` | `nomis-user-roles-api` | REST over `NOMIS_ENDPOINT_URL`, service, user or system token | confirmed | [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md), [nomis-user-roles-api › Interfaces](../nomis-user-roles-api/interfaces.md) |
| 7 | Upstream health checks | `hmpps-manage-users-api` | `hmpps-external-users-api`, `nomis-user-roles-api` | `HealthPingCheck` → `GET /health/ping` | confirmed | [hmpps-manage-users-api › Upstream adapters](../hmpps-manage-users-api/components/upstream-adapters.md), [hmpps-external-users-api › Interfaces](../hmpps-external-users-api/interfaces.md), [nomis-user-roles-api › Interfaces](../nomis-user-roles-api/interfaces.md) |
| 8 | Bulk role assignment audit (`BULK_USER_ROLES_ASSIGN_ROLE_*`) | `hmpps-manage-users-api` | `hmpps-audit-api` | `HmppsAuditService` to queue id `audit` | inferred | [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md), [hmpps-audit-api › Interfaces](../hmpps-audit-api/interfaces.md) |
| 9 | `ADD_ROLE` audit for external users | `hmpps-external-users-api` | `hmpps-audit-api` | `HmppsAuditService` to queue id `audit` | inferred | [hmpps-external-users-api › Interfaces](../hmpps-external-users-api/interfaces.md), [hmpps-audit-api › Interfaces](../hmpps-audit-api/interfaces.md) |
| 10 | Kotlin security, web-client and health starter | `hmpps-kotlin-lib` | `hmpps-manage-users-api`, `nomis-user-roles-api`, `hmpps-audit-api` | Maven `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | confirmed | [hmpps-kotlin-lib › Interfaces](../hmpps-kotlin-lib/interfaces.md) and each consumer's Interfaces page |
| 11 | SQS starter (queues, listeners, audit publisher, queue admin) | `hmpps-spring-boot-sqs` | `hmpps-manage-users-api`, `hmpps-external-users-api`, `hmpps-audit-api` | Maven `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` | confirmed | [hmpps-spring-boot-sqs › Interfaces](../hmpps-spring-boot-sqs/interfaces.md) and each consumer's Interfaces page |
| 12 | Node runtime libraries | `hmpps-typescript-lib` | `hmpps-manage-users` | npm `@ministryofjustice/hmpps-rest-client`, `hmpps-auth-clients`, `hmpps-audit-client`, `hmpps-monitoring`, `hmpps-azure-telemetry` | confirmed | [hmpps-typescript-lib › Interfaces](../hmpps-typescript-lib/interfaces.md), [hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md) |
| 13 | Library-side token verification contract | `hmpps-typescript-lib` (`VerificationClient`) | `token-verification-api` | `POST /token/verify` with the user's bearer token, response `{active}` | confirmed | [hmpps-typescript-lib › Auth clients](../hmpps-typescript-lib/components/auth-clients.md), [token-verification-api › Interfaces](../token-verification-api/interfaces.md) |
| 14 | Library-side audit message contract | `hmpps-typescript-lib` (`AuditClient`) | `hmpps-audit-api` | SQS JSON `{what, who, when, service, subjectId, subjectType, correlationId, details}` | inferred | [hmpps-typescript-lib › Interfaces](../hmpps-typescript-lib/interfaces.md) ("reached indirectly via the SQS queue"), [hmpps-audit-api › Event ingestion](../hmpps-audit-api/components/ingestion.md) |
| 15 | Library-side audit publisher contract | `hmpps-spring-boot-sqs` (`HmppsAuditService`) | `hmpps-audit-api` | SQS `HmppsAuditEvent` JSON, attribute `eventType=hmpps-audit-event` | inferred | [hmpps-spring-boot-sqs › Interfaces](../hmpps-spring-boot-sqs/interfaces.md), [hmpps-audit-api › Event ingestion](../hmpps-audit-api/components/ingestion.md) |

Totals: 10 confirmed and 5 inferred. All five inferred relationships go through the audit queue.

### Relationships that do not exist, despite matching names

The automatic name match also paired `hmpps-manage-users` with `hmpps-external-users-api` and `nomis-user-roles-api` on paths such as `GET /roles`, `POST /groups` and `DELETE /email-domains/{id}`. These pairs are **not** real relationships. The UI sends every call to `hmpps-manage-users-api` and "never calls them directly" ([hmpps-manage-users › Architecture](../hmpps-manage-users/architecture.md)). `hmpps-manage-users-api` exposes the same paths and forwards them upstream. Other pairs that are not direct relationships are listed on [Integration › Name matches rejected](integration.md#name-matches-rejected).

## Hosts per part (production)

| Part | Production host | Evidence |
|---|---|---|
| `hmpps-manage-users` | `manage-users.hmpps.service.justice.gov.uk` | [hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md) |
| `hmpps-manage-users-api` | `manage-users-api.hmpps.service.justice.gov.uk` | [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md) |
| `hmpps-external-users-api` | `external-users-api.hmpps.service.justice.gov.uk` | [hmpps-manage-users-api › Architecture](../hmpps-manage-users-api/architecture.md), [hmpps-external-users-api › Interfaces](../hmpps-external-users-api/interfaces.md) |
| `nomis-user-roles-api` | `nomis-user-roles-api.prison.service.justice.gov.uk` | [hmpps-manage-users-api › Architecture](../hmpps-manage-users-api/architecture.md), [nomis-user-roles-api › Interfaces](../nomis-user-roles-api/interfaces.md) |
| `token-verification-api` | `token-verification-api.prison.service.justice.gov.uk` | [token-verification-api › Interfaces](../token-verification-api/interfaces.md) |
| `hmpps-audit-api` | `audit-api.hmpps.service.justice.gov.uk` | [hmpps-audit-api › Interfaces](../hmpps-audit-api/interfaces.md) |

The libraries are not deployed. `hmpps-kotlin-lib` and `hmpps-spring-boot-sqs` publish to Maven Central, and `hmpps-typescript-lib` publishes to npmjs.com.
