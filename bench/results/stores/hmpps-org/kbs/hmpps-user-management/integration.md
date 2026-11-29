---
title: Integration
summary: Contracts between the parts of HMPPS user management - REST APIs, the audit and bulk-job SQS queues, shared Maven/npm libraries and shared data stores - with providers, consumers, rejected name matches and unmatched interfaces.
order: 30
sources:
  - hmpps-manage-users/interfaces.md
  - hmpps-manage-users/architecture.md
  - hmpps-manage-users-api/interfaces.md
  - hmpps-manage-users-api/components/upstream-adapters.md
  - hmpps-manage-users-api/components/bulk-role-jobs.md
  - hmpps-manage-users-api/development.md
  - hmpps-external-users-api/interfaces.md
  - hmpps-external-users-api/development.md
  - nomis-user-roles-api/interfaces.md
  - token-verification-api/interfaces.md
  - hmpps-audit-api/interfaces.md
  - hmpps-audit-api/components/ingestion.md
  - hmpps-kotlin-lib/interfaces.md
  - hmpps-spring-boot-sqs/interfaces.md
  - hmpps-typescript-lib/interfaces.md
---

# Integration

This page lists every contract that joins two parts of the system. Each contract appears once, with its provider, its consumers and links to the source pages that hold the details. For the confidence levels and the overall picture, see [Containers](containers.md).

## REST APIs

### hmpps-manage-users → hmpps-manage-users-api (confirmed)

Every data call from the UI goes through `ManageUsersApiClient` to `MANAGE_USERS_API_URL`. Each call carries the signed-in administrator's token (`asUser(token)`). The UI makes no client-credentials calls. `hmpps-manage-users-api` therefore applies its `@PreAuthorize` roles to the administrator, and the user-token adapters pass the administrator's rights on to the upstream systems ([hmpps-manage-users › Architecture](../hmpps-manage-users/architecture.md)).

| Area | Paths the UI calls | Where the API sends them | Evidence |
|---|---|---|---|
| Prison (DPS/NOMIS) users | `POST /prisonusers`, `GET /prisonusers/search`, `/prisonusers/download`, `/prisonusers/download/admins`, `/prisonusers/reference-data/caseloads`, `/prisonusers/{username}/details`, `…/administered-by`, `…/caseloads`, `…/roles`, `…/email`, `…/email/sync`, `…/enable-user`, `…/disable-user`, `POST /linkedprisonusers/admin\|general\|lsa` | `nomis-user-roles-api`. Also HMPPS Auth for emails and `external-users-api` for role names and email-domain checks | [hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md), [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md) |
| External users | `POST /externalusers/create`, `GET /externalusers/search`, `/externalusers/id/{userId}`, `/externalusers/crsgroup/{crsgroupcode}`, `/externalusers/me/assignable-groups`, `/externalusers/me/searchable-roles`, `/externalusers/{userId}/assignable-roles`, `…/roles`, `…/groups`, `…/email`, `…/enable`, `…/disable` | `hmpps-external-users-api`. Also GOV.UK Notify for emails | same |
| Groups | `POST /groups`, `GET/PUT/DELETE /groups/{group}`, `POST /groups/child`, `GET/PUT/DELETE /groups/child/{group}`, `GET /groups/subset/crs` | `hmpps-external-users-api` | same |
| Roles | `GET /roles`, `GET /roles/paged`, `POST /roles`, `GET/PUT /roles/{roleCode}`, `PUT …/description`, `PUT …/admintype` | `hmpps-external-users-api`, and `nomis-user-roles-api` when the admin type includes `DPS_ADM`/`DPS_LSA` | same, [hmpps-manage-users-api › Flows](../hmpps-manage-users-api/flows.md) |
| Email domains | `GET/POST /email-domains`, `GET/DELETE /email-domains/{id}` | `hmpps-external-users-api` | same |
| Allow list | `GET/POST /users/allowlist`, `GET /users/allowlist/{username}`, `PATCH /users/allowlist/{id}` | HMPPS Auth `/api/user/allowlist` (outside this system) | same |
| Current user, email, banner | `GET /users/me/caseloads`, `GET /users/{username}/email`, `GET /notification/banner/{page}` | `nomis-user-roles-api` `GET /me/caseloads`, HMPPS Auth, local config | same |
| Bulk jobs | `POST /bulk-jobs/user-role-additions`, `GET …`, `GET …/{id}`, `GET …/{id}/download` | Local Postgres and SQS, then `nomis-user-roles-api` | [hmpps-manage-users-api › Bulk role jobs](../hmpps-manage-users-api/components/bulk-role-jobs.md) |

The UI keeps TypeScript types for this API, generated from the dev `manage-users-api` `/v3/api-docs` by `generate-api-types.sh` ([hmpps-manage-users › Architecture](../hmpps-manage-users/architecture.md)).

### hmpps-manage-users-api → hmpps-external-users-api (confirmed)

Base URL `external-users.endpoint.url` (`EXTERNAL_USERS_ENDPOINT_URL`). Calls use either the service (client-credentials) client or the user client (forwarded caller token) ([hmpps-manage-users-api › Upstream adapters](../hmpps-manage-users-api/components/upstream-adapters.md)).

| Consumed by manage-users-api | Provided by external-users-api | Notes |
|---|---|---|
| `GET /users/{username}`, `GET /users/id/{userId}`, `GET /users?email=`, `GET /users/search`, `GET /users/crsgroup/{code}` | Same paths | Lookups and search. The username lookup is step one of the cross-source lookup |
| `POST /users/user/create`, `PUT /users/id/{userId}/email`, `GET /users/id/{userId}/password/present`, `PUT /users/{userId}/enable`, `PUT /users/{userId}/disable` | Same paths | User lifecycle |
| `/users/{userId}/roles[/{role}]`, `/users/username/{userName}/roles`, `/users/{userId}/assignable-roles`, `/users/me/searchable-roles` | Same paths (`{username}` spelling on the provider side) | Adding roles publishes `ADD_ROLE` (see [Audit queue](#audit-queue)) |
| `/users/{userId}/groups[/{group}]`, `/users/me/assignable-groups`, `/groups…` | Same paths | Adding to a group auto-assigns the group's automatic roles |
| `/roles`, `/roles/paged`, `/roles/{roleCode}`, `…/description`, `…/admintype` | Same paths (`{role}` on the provider side) | Role catalogue |
| `/email-domains[/{id}]`, `GET /validate/email-domain` | Same paths | Domain checks also run when DPS users are created |

Evidence: [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md), [hmpps-external-users-api › Interfaces](../hmpps-external-users-api/interfaces.md). The provider applies its own group-manager rules (`MaintainUserCheck`) on top of roles. Forwarding the user token is what makes those rules bite ([hmpps-external-users-api › Access control](../hmpps-external-users-api/components/access-control.md)).

### hmpps-manage-users-api → nomis-user-roles-api (confirmed)

Base URL `nomis.endpoint.url` (`NOMIS_ENDPOINT_URL`). Calls use the service, user or (for bulk jobs) system token. Downloads use a 3-minute extended timeout ([hmpps-manage-users-api › Upstream adapters](../hmpps-manage-users-api/components/upstream-adapters.md)).

| manage-users-api facade | nomis-user-roles-api endpoint |
|---|---|
| Cross-source lookup, `find-by-usernames` | `GET /users/basic/{username}`, `POST /users/basic/find-by-usernames`, `GET /users/{username}` |
| `GET /prisonusers/search`, `/download`, `/download/admins`, `GET /prisonusers?firstName&lastName`, by-email | `GET /users`, `GET /users/download`, `GET /users/download/admins`, `GET /users/staff`, `GET /users/user?email=` |
| `POST /prisonusers`, `POST /linkedprisonusers/*` | `POST /users/general-account`, `/admin-account`, `/local-admin-account`, `POST /users/link-*-account/{username}` |
| `PUT /prisonusers/{username}/enable-user`, `/disable-user` | `PUT /users/{username}/unlock-user`, `/lock-user` |
| `GET /prisonusers/{username}/administered-by` | `GET /users/{username}/administered-by/{admin}` |
| `/prisonusers/{username}/roles`, bulk jobs | `GET/POST /users/{username}/roles`, `DELETE /users/{username}/roles/{role}` (`caseloadId=NWEB`) |
| `/prisonusers/{username}/caseloads`, `/prisonusers/reference-data/caseloads` | `GET/POST /users/{username}/caseloads`, `DELETE …/{caseloadId}`, `GET /reference-data/caseloads` |
| `GET /users/me/caseloads`, `PUT /users/me/activeCaseLoad` | `GET /me/caseloads`, `PUT /users/{username}/default-caseload/{id}` |
| `POST /roles`, `PUT /roles/{roleCode}` (DPS admin types only) | `POST /roles`, `PUT /roles/{code}` |

Evidence: [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md), [nomis-user-roles-api › Interfaces](../nomis-user-roles-api/interfaces.md). The facade-to-endpoint pairing in each row comes from the adapter list on the consumer side. For the details of each call, see [hmpps-manage-users-api › User and role orchestration](../hmpps-manage-users-api/components/user-and-role-orchestration.md).

### hmpps-manage-users → token-verification-api (confirmed)

| Endpoint | Caller | When | Evidence |
|---|---|---|---|
| `POST /token/verify` | `VerificationClient` from `@ministryofjustice/hmpps-auth-clients`, sending the user's bearer token with no body | Every authenticated request when `TOKEN_VERIFICATION_ENABLED=true`. Returns `{active}` | [hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md), [hmpps-typescript-lib › Auth clients](../hmpps-typescript-lib/components/auth-clients.md), [token-verification-api › Interfaces](../token-verification-api/interfaces.md) |
| `DELETE /token/self` | `setUpAuthentication.ts` | Best-effort revocation on `/switch-account` | same |

The write side (`POST /token`, `POST /token/refresh`, `DELETE /token`, which need `ROLE_AUTH_TOKEN_VERIFICATION`) is called by HMPPS Auth, which is outside this system ([token-verification-api › Architecture](../token-verification-api/architecture.md)).

### Health pings (confirmed)

| Caller | Pinged | Mechanism |
|---|---|---|
| `hmpps-manage-users` `/health` | `hmpps-manage-users-api`, `token-verification-api`, HMPPS Auth | `GET /health/ping` per entry in `config.apis` ([hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md)) |
| `hmpps-manage-users-api` `/health` | `hmpps-external-users-api`, `nomis-user-roles-api`, HMPPS Auth, Delius | `HealthPingCheck` subclasses from `hmpps-kotlin-lib`, also used for start-up warm-up ([hmpps-manage-users-api › Upstream adapters](../hmpps-manage-users-api/components/upstream-adapters.md)) |
| `nomis-user-roles-api` `/health` | HMPPS Auth | `HmppsAuthHealthPing` ([nomis-user-roles-api › Interfaces](../nomis-user-roles-api/interfaces.md)) |

## Events and queues

### Audit queue

Three parts publish structured audit events, and `hmpps-audit-api` consumes them.

| Producer | Library | Queue binding | Events | Evidence |
|---|---|---|---|---|
| `hmpps-manage-users` | `@ministryofjustice/hmpps-audit-client` (`AuditService`) | `AUDIT_SQS_QUEUE_URL` from secret `sqs-hmpps-audit-secret`, `AUDIT_SERVICE_NAME=hmpps-manage-users` | Page views (for example `VIEW_DPS_USER`), mutations, searches, downloads (`DOWNLOAD_REPORT_*`), `SUBMIT_BULK_USER_ROLE_ADDITIONS_*` | [hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md), [hmpps-manage-users › Flows](../hmpps-manage-users/flows.md) |
| `hmpps-manage-users-api` | `HmppsAuditService` (`hmpps-sqs-spring-boot-starter`) | queue id `audit`, secret `sqs-hmpps-audit-secret` | `BULK_USER_ROLES_ASSIGN_ROLE_ATTEMPT/SUCCESS/FAILURE/REDUNDANT`, `service=hmpps-manage-users-api`, `subjectType=USERNAME` | [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md), [hmpps-manage-users-api › Development](../hmpps-manage-users-api/development.md) |
| `hmpps-external-users-api` | `HmppsAuditService` | queue id `audit`, `HMPPS_SQS_QUEUES_AUDIT_QUEUE_NAME` from `sqs-hmpps-audit-secret` | `ADD_ROLE`, `service=hmpps-external-users-api`, `subjectType=USER_ID`, `details={"addedRoles":[…]}` | [hmpps-external-users-api › Interfaces](../hmpps-external-users-api/interfaces.md), [hmpps-external-users-api › Flows](../hmpps-external-users-api/flows.md) |
| `hmpps-audit-api` itself | `AuditQueueService` | `auditqueue` | Self-audit of reads (`AUDIT_GET_ALL_PAGED`, `AUDIT_GET_BY_USER`) | [hmpps-audit-api › Event ingestion](../hmpps-audit-api/components/ingestion.md) |

**Consumer:** `hmpps-audit-api` listens on four queues. Each has a DLQ, and the production names are:

- `Digital-Prison-Services-prod-hmpps_audit_queue` (queue id `auditqueue`, staff stream);
- `…_hmpps_prisoner_audit_queue`;
- `…_hmpps_person_on_probation_audit_queue`;
- `…_hmpps_audit_users_queue` (`CREATE_USER` events).

It reads the names from secrets such as `sqs-audit-queue-secret` ([hmpps-audit-api › Interfaces](../hmpps-audit-api/interfaces.md)).

**Why this relationship is only inferred:** the producers take the queue from `sqs-hmpps-audit-secret`, and the consumer takes it from `sqs-audit-queue-secret`. None of the sources shows that the two secrets name the same queue. The message shapes do line up: the producers send `what`, `who`, `when`, `service`, `subjectId`, `subjectType` and `details`, which is the `AuditEvent` model that `hmpps-audit-api` reads ([hmpps-audit-api › Event ingestion](../hmpps-audit-api/components/ingestion.md), [hmpps-typescript-lib › Interfaces](../hmpps-typescript-lib/interfaces.md)). Staff actions would most plausibly land on the staff stream (`auditqueue`), but the sources do not confirm it.

`nomis-user-roles-api` does not publish to the audit queue. It records its changes only as Application Insights `NURA-*` custom events ([nomis-user-roles-api › Architecture](../nomis-user-roles-api/architecture.md)).

### Bulk-job queues (internal to hmpps-manage-users-api)

`bulkuserjobqueue` and `bulkuserjobitemqueue` are published and consumed only by `hmpps-manage-users-api`. Their real names come from the `sqs-manage-users-bulk-user-*-secret` secrets ([hmpps-manage-users-api › Bulk role jobs](../hmpps-manage-users-api/components/bulk-role-jobs.md), [hmpps-manage-users-api › Development](../hmpps-manage-users-api/development.md)). No other part uses them.

## Shared libraries

| Library (provider) | Artifact | Consumers in this system | What consumers use | Evidence |
|---|---|---|---|---|
| `hmpps-kotlin-lib` | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | `hmpps-manage-users-api`, `nomis-user-roles-api`, `hmpps-audit-api` | Resource-server security (`HmppsAuthenticationHolder`, `AuthAwareAuthenticationToken`, `ResourceServerConfigurationCustomizer`), `authorisedWebClient` (the system token in manage-users-api), `HealthPingCheck` | [hmpps-kotlin-lib › Interfaces](../hmpps-kotlin-lib/interfaces.md), [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md), [nomis-user-roles-api › Interfaces](../nomis-user-roles-api/interfaces.md), [hmpps-audit-api › Interfaces](../hmpps-audit-api/interfaces.md) |
| `hmpps-spring-boot-sqs` | `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` | `hmpps-manage-users-api`, `hmpps-external-users-api`, `hmpps-audit-api` | `HmppsQueueService`, `HmppsAuditService`, `hmppsQueueContainerFactoryProxy` for `@SqsListener`, `/queue-admin/*` endpoints (documented in use by `hmpps-audit-api`) | [hmpps-spring-boot-sqs › Interfaces](../hmpps-spring-boot-sqs/interfaces.md), [hmpps-spring-boot-sqs › Messaging helpers](../hmpps-spring-boot-sqs/components/messaging.md) |
| `hmpps-typescript-lib` | `@ministryofjustice/hmpps-rest-client`, `hmpps-auth-clients`, `hmpps-audit-client`, `hmpps-monitoring`, `hmpps-azure-telemetry` | `hmpps-manage-users` | `RestClient`/`asUser`, `AuthenticationClient`, `VerificationClient`, `RedisTokenStore`, `AuditServiceFactory`, `/health` `/info` `/ping`, telemetry middleware | [hmpps-typescript-lib › Interfaces](../hmpps-typescript-lib/interfaces.md), [hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md) |

The versions each consumer pins are not recorded in the consumer knowledge bases. The library pages give the current versions: kotlin starter `3.1.0`, sqs starter `7.6.0`, auth-clients `3.1.0`.

## Shared data stores

| Store | Owner | Users within this system | Notes | Evidence |
|---|---|---|---|---|
| `auth-db` (Postgres) | HMPPS Auth (external) | `hmpps-external-users-api`, read and write over R2DBC | Flyway is off in deployed environments, so schema changes must start in hmpps-auth. Credentials come from `hmpps-auth-rds-instance-output` | [hmpps-external-users-api › Architecture](../hmpps-external-users-api/architecture.md), [hmpps-external-users-api › Data model](../hmpps-external-users-api/data-model.md) |
| NOMIS Oracle DB | NOMIS (external) | `nomis-user-roles-api`, read and write over JDBC | Flyway is off in production. H2 emulation is used for dev and tests | [nomis-user-roles-api › NOMIS database access](../nomis-user-roles-api/components/nomis-database-access.md) |

No data store is shared between two parts of *this* system. `hmpps-manage-users` and `token-verification-api` each use their own Redis (`hmpps-redis` and `tva-elasticache-redis`). `hmpps-manage-users-api` and `hmpps-audit-api` each use their own RDS Postgres. See [Data ownership](data.md).

## Name matches rejected

The automatic join on identical names produced some pairs that the pages contradict:

| Matched pair | Why rejected | Evidence |
|---|---|---|
| `hmpps-manage-users` consumes `GET/POST /roles`, `GET /roles/paged`, `GET /roles/{role}`, `PUT /roles/{role}…`, `/groups…`, `/email-domains…` "provided by" `hmpps-external-users-api` or `nomis-user-roles-api` | The UI calls only `hmpps-manage-users-api`, which provides the same paths and forwards them upstream | [hmpps-manage-users › Architecture](../hmpps-manage-users/architecture.md) |
| `hmpps-external-users-api` consumes topic `audit` "provided by" `hmpps-manage-users-api` | `audit` is a local hmpps-sqs queue id in each service. Both services are producers onto the HMPPS audit queue, and neither consumes from the other | [hmpps-external-users-api › Interfaces](../hmpps-external-users-api/interfaces.md), [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md) |
| `hmpps-kotlin-lib` consumes `GET /health/ping` "provided by" `hmpps-manage-users-api` and `token-verification-api` | The library's `HealthPingCheck` calls whatever downstream a host configures. In this system, `hmpps-manage-users-api` is the host that uses it, against its upstreams | [hmpps-kotlin-lib › Interfaces](../hmpps-kotlin-lib/interfaces.md) |

## Unmatched interfaces

### Consumed, with no provider in this system

| Consumer | Interface | Status |
|---|---|---|
| all deployables | `hmpps-auth`: `GET /oauth/authorize`, `POST /oauth/token`, `GET /.well-known/jwks.json` (`/auth/.well-known/jwks.json` for token-verification-api) | External system: HMPPS Auth |
| `hmpps-manage-users-api` | HMPPS Auth `/api/*` (`/api/new-token`, `/api/token/*`, `/api/user/*`, `/api/azureuser/{username}`, `/api/services/{serviceCode}`, `/api/prisonuser/*`, `/api/externaluser/sync/*`, `/api/user/allowlist*`) | External: HMPPS Auth |
| `hmpps-manage-users-api` | `hmpps-auth-and-delius` `GET /user/{username}`; GOV.UK Notify | External |
| `hmpps-external-users-api` | datastore `auth-db` | External, owned by HMPPS Auth |
| `nomis-user-roles-api` | NOMIS tables (`STAFF_USER_ACCOUNTS`, `CASELOADS`, `OMS_ROLES`, `LAA_*`, …), `DBA_USERS`, `SYS.USER$`, `oms_utils` | External: NOMIS Oracle |
| `hmpps-audit-api` | queues `Digital-Prison-Services-prod-hmpps_*_queue/_dlq` | Consumed here. Producers inside the system are matched only by inference (see [Audit queue](#audit-queue)). The producers of the prisoner, person-on-probation and `CREATE_USER` queues are not determined |
| `hmpps-manage-users`, `token-verification-api`, `hmpps-manage-users-api`, `hmpps-audit-api` | `hmpps-redis`, `tva-elasticache-redis`, `PostgreSQL (RDS)`, `hmpps-audit-rds-secret`, S3, Athena/Glue | Each part's own infrastructure |
| `hmpps-audit-api` | `ghcr.io/ministryofjustice/hmpps-devops-tools` | Image for the DLQ housekeeping CronJob |
| `hmpps-manage-users` | DPS Core UI, ServiceNow (links only) | External |
| `hmpps-typescript-lib` | Redis key prefix `systemToken`, `devsecops-hooks`, npm registry | Library-side configuration and tooling |
| all | Azure Application Insights; third-party packages (Spring Boot, AWS SDK, OpenTelemetry, ESLint and others) | External platform and packages |

### Provided, with no consumer in this system

| Provider | Interface | Notes |
|---|---|---|
| `hmpps-audit-api` | `POST /audit/paged`, `/audit/query`, `/audit/prisoner/*`, `/audit/persononprobation/*`, partition repair, `/internal/*` test endpoints | No part of this system reads audit data. The callers ("UIs, ops, CI tests") are not named ([hmpps-audit-api › Architecture](../hmpps-audit-api/architecture.md)) |
| `hmpps-manage-users-api` | `GET /users/{username}`, `/users/me*`, `GET /users/search`, `POST /users/has-role`, `PUT /users/me/activeCaseLoad`, `GET /roles/delius`, `GET /prisonusers`, `/prisonusers/find-by-caseload-and-role`, `/prisonusers/by-email/{email}/details`, `POST /prisonusers/find-by-usernames`, `GET /externalusers`, `GET /externalusers/{username}`, `GET /groups` | For other HMPPS services. Callers are not determined. The UI client defines `GET /users/me` and `/users/me/roles` but uses them only in tests |
| `nomis-user-roles-api` | `POST /users/{username}/authenticate`, `record-sign-in`, `change-password`, `change-email`, `change-name`, `DELETE /users/{username}`, `GET /users/staff/{staffId}`, `/users/emails`, `/users/lastnames`, `/me`, `/me/roles`, `DELETE /roles/{roleCode}`, `POST /users/add-roles/{roleCode}`, `/remove-roles/{roleCode}`, `/reassign-roles`, `PUT /agency/{agencyId}/staff-members/{staffId}/staff-role/{staffRole}` | Callers are not named. The sign-in endpoints suggest a sign-in service, and the bulk endpoints are used by the ops scripts |
| `hmpps-external-users-api` | `GET /users/lastnames`, `PUT /roles/{roleCode}/hide`, `POST /groups/{group}/roles/{role}` | Not listed explicitly by `hmpps-manage-users-api`. Its adapter list says only `/groups…` |
| `token-verification-api` | `POST /token`, `POST /token/refresh`, `DELETE /token` | Called by HMPPS Auth (external) |
| `hmpps-kotlin-lib` | `GET /subject-access-request`, `/subject-access-request/template` | Whether any part implements a SAR service interface is not determined |
| `hmpps-spring-boot-sqs` | `/queue-admin/*` | Added to each consuming service. Only `hmpps-audit-api` documents using it (DLQ CronJob, `ROLE_AUDIT_API_QUEUE_ADMIN`) |
| `hmpps-typescript-lib` | `@ministryofjustice/eslint-config-hmpps`, `hmpps-precommit-hooks`, `hmpps-npm-script-allowlist`, `frontend-types` and their CLIs | The UI knowledge base does not record whether it uses them |
| `hmpps-manage-users` | Browser routes (for example `/manage-dps-users/{userId}/details`, described as "a common deep-link target") | Used by administrators. Which systems deep-link here is not determined |
