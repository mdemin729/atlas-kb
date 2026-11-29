---
title: Runtime flows
summary: Sequence diagrams for the key scenarios - cross-source user lookup, creating a DPS user with an initial-password email, creating a DPS role in two systems, and a bulk role job end to end.
order: 60
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/UserService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/prison/UserService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/adapter/email/NotificationService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/RolesService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/bulkjob/
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/event/
---

# Runtime flows

## 1. Look up a user in any source (`GET /users/{username}`)

```mermaid
sequenceDiagram
  participant caller as Caller
  participant api as manage-users-api
  participant ext as external-users-api
  participant nomis as nomis-user-roles-api
  participant auth as HMPPS Auth
  participant delius as hmpps-auth-and-delius
  caller->>api: GET /users/JSMITH (JWT)
  api->>ext: GET /users/JSMITH (service token)
  ext-->>api: 404 (ignored, null)
  api->>nomis: GET /users/basic/JSMITH (skipped if username has @)
  alt found in NOMIS
    nomis-->>api: PrisonUserBasicDetails
  else not found
    api->>auth: GET /api/azureuser/JSMITH (only if username is a UUID)
    api->>delius: GET /user/JSMITH (skipped if username has @)
  end
  api->>auth: GET /api/user/JSMITH/nomis
  auth-->>api: AuthUser with uuid
  api-->>caller: UserDetailsDto (authSource nomis, uuid)
```

`UserService.findUserByUsername` uses `getIgnoreError` lookups, so an upstream failure in one source counts as "not here" and the next source is tried. If no source has the user, the result is a 404 (`NotFoundException`). `GET /users/{username}/roles` uses the same order. `POST /users/has-role` uses it too, but with 404-only handling, so an upstream outage gives an error instead of `hasRole=false`.

## 2. Create a DPS user (`POST /prisonusers`)

```mermaid
sequenceDiagram
  participant ui as hmpps-manage-users UI
  participant api as manage-users-api
  participant ext as external-users-api
  participant nomis as nomis-user-roles-api
  participant auth as HMPPS Auth
  participant notify as GOV.UK Notify
  ui->>api: POST /prisonusers (ROLE_CREATE_USER)
  api->>ext: GET /validate/email-domain?emailDomain=...
  alt domain not allowed
    api-->>ui: 409 Invalid Email domain
  end
  api->>nomis: POST /users/general-account (caller token)
  alt 409 from NOMIS
    api-->>ui: 409 USER_EXISTS
  end
  nomis-->>api: PrisonUser
  api->>auth: POST /api/new-token (service token, source nomis)
  auth-->>api: token
  api->>notify: sendEmail(create-initial-password template, resetLink)
  api-->>ui: PrisonUser
```

The link is `${hmpps-auth.external.endpoint.url}/initial-password?token=...` (`NotificationService.buildLink`). `DPS_ADM` and `DPS_LSA` users go to `/users/admin-account` and `/users/local-admin-account` instead. If Notify fails, the `DPSUserCreateFailure` telemetry event is recorded and the error is passed on. The NOMIS account has already been created by then.

## 3. Create a role used by DPS (`POST /roles`)

```mermaid
sequenceDiagram
  participant ui as hmpps-manage-users UI
  participant api as manage-users-api
  participant nomis as nomis-user-roles-api
  participant ext as external-users-api
  ui->>api: POST /roles adminType DPS_ADM,DPS_LSA (ROLE_ROLES_ADMIN)
  api->>nomis: POST /roles code, name cut to 30 chars, adminRoleOnly false
  api->>ext: POST /roles roleCode, roleName, description, adminType list
  api-->>ui: 201
```

The NOMIS write is skipped when the role has no DPS admin type. The two writes are not transactional: if the external-users call fails after NOMIS succeeds, the role exists only in NOMIS.

## 4. Bulk role job

```mermaid
sequenceDiagram
  participant admin as Admin
  participant api as BulkJobsController
  participant db as Postgres
  participant q1 as bulkuserjobqueue
  participant jl as BulkUserJobListener
  participant q2 as bulkuserjobitemqueue
  participant il as BulkUserJobItemListener
  participant nomis as nomis-user-roles-api
  participant audit as audit queue
  admin->>api: POST /bulk-jobs/user-role-additions (CSV + roles)
  api->>db: insert job PENDING and items CREATED
  api-->>admin: 202 id
  api->>q1: BulkUserJobEvent jobId (after commit)
  q1->>jl: message
  loop each CREATED item
    jl->>db: CREATED to CLAIMED to PUBLISHED
    jl->>q2: BulkUserJobItemMessage
  end
  q2->>il: message (max 3 concurrent)
  il->>db: PUBLISHED to STARTED
  il->>audit: BULK_USER_ROLES_ASSIGN_ROLE_ATTEMPT
  il->>nomis: POST /users/{username}/roles?caseloadId=NWEB (system token, rate limited)
  nomis-->>il: 200 or 404 or 409
  il->>audit: SUCCESS or FAILURE or REDUNDANT
  il->>db: STARTED to SUCCESS or ERROR
  il->>db: mark job COMPLETE if all items terminal
```

If any step fails part-way, the item stays in an intermediate state. Every 5 minutes, `BulkUserJobReconciler` republishes items stuck for longer than an hour and completes finished jobs. Details are in [Bulk role jobs](components/bulk-role-jobs.md).
