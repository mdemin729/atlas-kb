---
title: Data model
summary: The bulk_user_job and bulk_user_job_item Postgres tables (the only data owned), Flyway migrations, JPA entities, status enums, key queries and main pass-through DTOs.
order: 70
sources:
  - src/main/resources/db/migration/V1_0__bulk_user_job.sql
  - src/main/resources/db/migration/V1_1__add_claimed_at_to_bulk_user_job_item.sql
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/repository/model/BulkUserJob.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/repository/model/BulkUserJobItem.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/repository/BulkUserJobRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/repository/BulkUserJobItemRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/model/
  - src/main/resources/application.yml
---

# Data model

User, role, group and caseload data are **not** stored here. They belong to HMPPS Auth, hmpps-external-users-api, nomis-user-roles-api and Delius, and this service only passes them through. The only data it saves is bulk-job state in PostgreSQL (`spring.datasource` in `application.yml`; H2 in PostgreSQL mode for the `test` profile).

## Tables

```mermaid
erDiagram
  bulk_user_job ||--o{ bulk_user_job_item : "has items"
  bulk_user_job {
    UUID id PK
    TEXT jira_reference
    TEXT status
    TEXT requested_by
    TIMESTAMPTZ request_date_time
  }
  bulk_user_job_item {
    UUID id PK
    TEXT username
    TEXT rolename
    TEXT status
    TEXT result
    UUID bulk_user_job_id FK
    TIMESTAMPTZ claimed_at
  }
```

| Migration | Change |
|---|---|
| `V1_0__bulk_user_job.sql` | Creates both tables and the foreign key `fk_bulk_job` |
| `V1_1__add_claimed_at_to_bulk_user_job_item.sql` | Adds `claimed_at`, used to detect stuck items |

Flyway runs at startup (`spring.flyway.enabled: true`, `baseline-on-migrate: true`). There are no indexes beyond the primary keys in the migrations.

## Entities

| Entity | Table | Notes |
|---|---|---|
| `BulkUserJob` | `BULK_USER_JOB` | `status`: `BulkUserJobStatus` `PENDING` → `COMPLETE`. `requestDateTime` defaults to now. `jobItems` is a lazy `@OneToMany` with cascade ALL and orphan removal. `addItem(user, role)` creates the items |
| `BulkUserJobItem` | `BULK_USER_JOB_ITEM` | `status`: `CREATED`, `CLAIMED`, `PUBLISHED`, `STARTED`, `SUCCESS`, `ERROR`. `result` holds the error reason ("User not found", "System issue"). `claimedAt` is an `Instant` |
| `BulkUserJobDetails` | (projection) | Built by `findDetailsById` with `totalCount`, `successCount`, `errorCount` |

Statuses are stored as strings (`@Enumerated(EnumType.STRING)`).

## Repository queries that matter

| Method | Purpose |
|---|---|
| `BulkUserJobItemRepository.updateStatusIfCurrent` / `updateStatusAndResultIfCurrent` | Compare-and-set status change, returns rows updated. All item state changes go through these |
| `BulkUserJobRepository.markCompleteIfAllItemsTerminal` | Conditional `UPDATE` to `COMPLETE` when there are no non-terminal items |
| `findIncompleteJobIds` | Jobs for the reconciler |
| `findByBulkUserJobIdAndStatusAndClaimedAtBefore`, `findByBulkUserJobIdAndStatusAndJobRequestedBefore` | Stuck-item detection |
| `findWithJobItemsById` | Job with items, fetch-joined |
| `findByJiraReferenceContainingIgnoreCaseOrRequestedByContainingIgnoreCase` | Listing / search, sorted by `RequestDateTime` desc |
| `streamByBulkUserJobId` | Streams items for the CSV download |
| `findCompletedJobById` | Checks that a job can be downloaded |

## Pass-through domain model (`model/`)

The main DTOs, which mostly mirror upstream payloads:

| Type | Meaning |
|---|---|
| `AuthSource` | `auth`, `azuread`, `delius`, `nomis`, `none` |
| `GenericUser` | Merged user: `username`, `active`, `name`, `authSource`, `staffId`, `activeCaseLoadId`, `userId`, `uuid`, `roles` |
| `ExternalUser`, `PrisonUser*`, `AzureUser`, `DeliusUser` | Source-specific users, each with `toGenericUser()` |
| `Role`, `AdminType`, `PrisonUserRole`, `UserCaseloadDetail`, `UserGroup`, `Group`, `ChildGroup`, `EmailDomain` | Roles, caseloads, groups, domains |
| `PrisonUserFilter`, `PrisonUserStatus` | Filters for prison-user search and downloads |
| `DPS_CASELOAD = "NWEB"` | The DPS caseload used for role assignments (`model/PrisonUserRole.kt`) |
