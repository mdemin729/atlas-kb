---
title: Cross-service flows
summary: Sequence diagrams for scenarios that cross part boundaries - sign-in with token verification, creating a DPS user, creating a DPS role, adding an external user to a group, a bulk role job, and an audit event's path into hmpps-audit-api.
order: 40
sources:
  - hmpps-manage-users/flows.md
  - hmpps-manage-users/interfaces.md
  - hmpps-manage-users-api/flows.md
  - hmpps-manage-users-api/components/upstream-adapters.md
  - hmpps-manage-users-api/components/bulk-role-jobs.md
  - hmpps-external-users-api/flows.md
  - nomis-user-roles-api/architecture.md
  - token-verification-api/architecture.md
  - hmpps-audit-api/components/ingestion.md
  - hmpps-audit-api/architecture.md
---

# Cross-service flows

Each flow shows only the hops between parts and to external systems. Each walkthrough links to the source flow that holds the internal detail. The audit-queue hops are inferred (see [Integration › Audit queue](integration.md#audit-queue)).

## 1. Sign-in and per-request token verification

```mermaid
sequenceDiagram
  participant b as Browser
  participant ui as hmpps-manage-users
  participant auth as HMPPS Auth
  participant tva as token-verification-api
  participant api as hmpps-manage-users-api
  b->>ui: GET /manage-roles without a session
  ui-->>b: 302 to HMPPS Auth /oauth/authorize
  b->>auth: login
  auth->>tva: POST /token?authJwtId=... registers the jti
  auth-->>b: 302 /sign-in/callback?code
  b->>ui: GET /sign-in/callback
  ui->>auth: POST /oauth/token with Basic client creds
  auth-->>ui: access token, user_name, auth_source
  b->>ui: GET /manage-roles
  ui->>tva: POST /token/verify with the user bearer token
  tva-->>ui: active true
  ui->>api: GET /roles/paged as the user
  api-->>ui: roles page
  ui-->>b: 200 HTML
```

Walkthrough:

1. The UI signs the user in with the OAuth2 authorization-code flow (passport-oauth2) against HMPPS Auth ([hmpps-manage-users › Flows](../hmpps-manage-users/flows.md)).
2. HMPPS Auth registers each token's `jti` in `token-verification-api` when it issues it. On logout it deletes every token of the auth session (`DELETE /token?authJwtId=`) ([token-verification-api › Architecture](../token-verification-api/architecture.md)). The diagram places the registration step by convention. The sources do not say exactly when HMPPS Auth makes this call within its own flow.
3. The UI verifies the token on **every** authenticated request. If the token is inactive, the user is sent back to `/sign-in`.
4. If a later API call returns 401 or 403, the UI redirects to `/sign-out`.
5. `/switch-account` calls `DELETE /token/self` and then signs in again.

`token-verification-api` treats its records as an allow-list. A token that was never registered, or whose record has passed the 24-hour TTL, verifies as `active: false`.

## 2. Create a DPS (NOMIS) user

```mermaid
sequenceDiagram
  participant ui as hmpps-manage-users
  participant api as hmpps-manage-users-api
  participant ext as hmpps-external-users-api
  participant nura as nomis-user-roles-api
  participant auth as HMPPS Auth
  participant notify as GOV.UK Notify
  ui->>api: POST /prisonusers as the user, ROLE_CREATE_USER
  api->>ext: GET /validate/email-domain?emailDomain=...
  alt domain not allowed
    api-->>ui: 409 Invalid Email domain
  end
  api->>nura: POST /users/general-account with caller token
  nura-->>api: PrisonUser, Oracle schema user created
  api->>auth: POST /api/new-token with service token
  auth-->>api: token
  api->>notify: initial-password email with HMPPS Auth link
  api-->>ui: PrisonUser
```

`DPS_ADM` and `DPS_LSA` users go to `POST /users/admin-account` and `/users/local-admin-account` instead. In NOMIS every login is also an Oracle schema user, created through `oms_utils.create_user`, and the account is given the `NWEB` caseload for DPS roles ([nomis-user-roles-api › Architecture](../nomis-user-roles-api/architecture.md)). If Notify fails, the NOMIS account already exists and the error is passed back to the caller ([hmpps-manage-users-api › Flows](../hmpps-manage-users-api/flows.md)).

## 3. Create a role used by DPS

```mermaid
sequenceDiagram
  participant ui as hmpps-manage-users
  participant api as hmpps-manage-users-api
  participant nura as nomis-user-roles-api
  participant ext as hmpps-external-users-api
  ui->>api: POST /roles adminType DPS_ADM and DPS_LSA, ROLE_ROLES_ADMIN
  api->>nura: POST /roles with name cut to 30 chars
  api->>ext: POST /roles with code, name, description, admin types
  api-->>ui: 201
```

The role catalogue lives in two systems of record. The NOMIS write happens only when the admin types include `DPS_ADM` or `DPS_LSA`. The external-users write always happens. The two writes are **not transactional**, so a failure after the NOMIS step leaves the role in NOMIS only ([hmpps-manage-users-api › Flows](../hmpps-manage-users-api/flows.md)). See [Data ownership › Roles](data.md#roles-live-in-two-places).

## 4. Add an external user to a group

```mermaid
sequenceDiagram
  participant ui as hmpps-manage-users
  participant api as hmpps-manage-users-api
  participant ext as hmpps-external-users-api
  participant db as auth-db
  participant q as HMPPS audit queue
  participant audit as hmpps-audit-api
  ui->>api: PUT /externalusers/{userId}/groups/{group} as the user
  api->>ext: PUT /users/{userId}/groups/{group} forwarding the user token
  ext->>ext: role check then MaintainUserCheck group overlap
  ext->>db: INSERT user_group
  ext->>db: INSERT user_role for missing automatic roles
  ext->>q: ADD_ROLE event, service hmpps-external-users-api
  ext-->>api: 204
  api-->>ui: 204
  q->>audit: SqsListener stores the event in Postgres
```

Forwarding the administrator's token lets `hmpps-external-users-api` keep group managers inside their own groups ([hmpps-external-users-api › Access control](../hmpps-external-users-api/components/access-control.md)). `ADD_ROLE` is published even when no automatic roles were missing ([hmpps-external-users-api › Flows](../hmpps-external-users-api/flows.md)). The adapter-to-path pairing comes from [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md).

## 5. Bulk role addition job

```mermaid
sequenceDiagram
  participant ui as hmpps-manage-users
  participant api as hmpps-manage-users-api
  participant db as manage-users-api Postgres
  participant bq as bulk-job SQS queues
  participant nura as nomis-user-roles-api
  participant q as HMPPS audit queue
  ui->>q: SUBMIT_BULK_USER_ROLE_ADDITIONS_ATTEMPT
  ui->>api: POST /bulk-jobs/user-role-additions with CSV and roles
  api->>db: job PENDING, items CREATED
  api-->>ui: 202 with job id
  api->>bq: BulkUserJobEvent then one message per item
  bq->>api: item listener, max 3 concurrent
  api->>q: BULK_USER_ROLES_ASSIGN_ROLE_ATTEMPT
  api->>nura: POST /users/{username}/roles?caseloadId=NWEB with system token
  nura-->>api: 200 or 404 or 409
  api->>q: SUCCESS or FAILURE or REDUNDANT
  api->>db: item SUCCESS or ERROR, job COMPLETE when all done
  ui->>api: GET /bulk-jobs/user-role-additions/{id}
  ui->>api: GET /bulk-jobs/user-role-additions/{id}/download
```

The UI validates the CSV and keeps the request in the session until submission. After that it only reads the status back ([hmpps-manage-users › Flows](../hmpps-manage-users/flows.md)). The API calls NOMIS with a **system** client-credentials token, because the listener runs outside any inbound request. Calls are throttled by a rate limiter. A reconciler runs every 5 minutes and republishes stuck items ([hmpps-manage-users-api › Bulk role jobs](../hmpps-manage-users-api/components/bulk-role-jobs.md)).

## 6. An audit event from producer to search

```mermaid
sequenceDiagram
  participant prod as Producer, e.g. hmpps-manage-users
  participant q as Staff audit queue
  participant dlq as Audit DLQ
  participant audit as hmpps-audit-api
  participant pg as Audit Postgres
  participant cron as queue-housekeeping-cronjob
  participant reader as Authorised reader
  prod->>q: AuditEvent JSON what, who, when, service, details
  q->>audit: HMPPSAuditListener
  audit->>audit: patch subjectType, cleanse details
  audit->>pg: insert into staff.audit_event
  alt processing throws
    q->>dlq: after redeliveries
    cron->>audit: PUT /queue-admin/retry-all-dlqs every 10 minutes
  end
  reader->>audit: POST /audit/paged with ROLE_AUDIT
  audit->>q: self-audit AUDIT_GET_ALL_PAGED
  audit-->>reader: Page of AuditDto
```

Which stream the user-management events land on is not stated by any source. The staff queue shown here is an inference. Per-event S3/Parquet archiving is switched off (`SAVE_TO_S3_BUCKET=false`) in dev, preprod and prod. A daily consolidation job is enabled in dev only ([hmpps-audit-api › Architecture](../hmpps-audit-api/architecture.md), [hmpps-audit-api › Event ingestion](../hmpps-audit-api/components/ingestion.md)).

## Flows not covered

- **Cross-source user lookup** (`GET /users/{username}`) is used by other HMPPS services, not by the UI. It tries external users, then NOMIS, then Azure (via HMPPS Auth), then Delius. See [hmpps-manage-users-api › Flows](../hmpps-manage-users-api/flows.md).
- **NOMIS sign-in support** (`POST /users/{username}/authenticate`, `record-sign-in`). The caller is not named in the sources ([nomis-user-roles-api › Flows](../nomis-user-roles-api/flows.md)).
