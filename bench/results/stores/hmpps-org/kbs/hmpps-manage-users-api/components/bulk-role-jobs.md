---
title: Bulk role jobs
summary: How CSV bulk role-assignment jobs for NOMIS users run - two SQS queues, the item state machine with compare-and-set updates, rate limiting, audit events and the scheduled reconciler.
order: 50
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/resource/bulkjob/BulkJobsController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/bulkjob/BulkUserJobService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/bulkjob/BulkUserJobItemService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/bulkjob/BulkUserJobItemRoleAssignmentService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/bulkjob/BulkUserJobReconciliationService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/event/
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/scheduled/BulkUserJobReconciler.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/repository/
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/config/BulkJobThrottlingConfiguration.kt
  - src/main/resources/application.yml
---

# Bulk role jobs

An administrator with `ROLE_MANAGE_USER_BULK_JOBS` uploads a CSV of usernames and a list of role codes. The service then adds every role to every user in NOMIS (DPS caseload `NWEB`) in the background. This is the only stateful feature of the service and the only one that uses Postgres and its own SQS queues.

## Pieces

| Piece | Class | Role |
|---|---|---|
| REST | `resource/bulkjob/BulkJobsController.kt` | Create, list, get details, download results CSV |
| Job creation | `service/bulkjob/BulkUserJobService.kt` | Parse the CSV, save the job and its items in one transaction, publish the job event **after commit** |
| Job fan-out | `event/BulkUserJobListener.kt` → `BulkUserJobItemService.processJobItem` | Listens on `bulkuserjobqueue`, claims each `CREATED` item and publishes one message per item |
| Item processing | `event/BulkUserJobItemListener.kt` → `BulkUserJobItemRoleAssignmentService` | Listens on `bulkuserjobitemqueue` (concurrency from config), rate limits, calls NOMIS, records the result |
| Publishers | `event/BulkJobPublisher.kt`, `event/BulkUserJobItemPublisher.kt` | `HmppsQueueService.findByQueueId(...)`, then `sendMessage(...).join()` |
| Recovery | `scheduled/BulkUserJobReconciler.kt` → `BulkUserJobReconciliationService` | Republishes stuck items and marks jobs `COMPLETE` |
| Persistence | `repository/BulkUserJobRepository.kt`, `BulkUserJobItemRepository.kt` | JPA, plus conditional `UPDATE ... WHERE status = :currentStatus` |

Messages:
- `BulkUserJobEvent { jobId }`
- `BulkUserJobItemMessage { jobId, jobItemId, username, rolename, jiraReference, requestedBy }`

## Input rules

- `userCsv` must not be empty and its filename must end in `.csv` (`BulkJobsController.validateCsvFile`).
- Every row must have exactly one column. An optional first-row header `userId` (case-insensitive) is dropped. At least one user is required (`BulkUserJobService.parseFileForUsers`).
- Items are the cross-product users × `bulkJobDetails.roles`. If there are more items than `large-batch-warning-threshold` (5000), the service records the `BulkRoleAssignmentLargeBatch` telemetry event after commit, but the job still runs.
- `requestedBy` is `authentication.name`.

## Item state machine

```mermaid
stateDiagram-v2
  [*] --> CREATED: job saved
  CREATED --> CLAIMED: job listener or reconciler claims
  CLAIMED --> PUBLISHED: marked before item message is sent
  CLAIMED --> CLAIMED: stale claim republished
  PUBLISHED --> PUBLISHED: stale publish republished
  PUBLISHED --> STARTED: item listener claims
  STARTED --> SUCCESS: role added or 409 already has role
  STARTED --> ERROR: 404 User not found or System issue
  SUCCESS --> [*]
  ERROR --> [*]
```

Each transition is a compare-and-set: `updateStatusIfCurrent` / `updateStatusAndResultIfCurrent` only update when the row is still in the expected status, and return the number of rows updated. This makes duplicate SQS deliveries and races between pods or with the reconciler safe. Whoever loses the update logs and skips. `claimed_at` is refreshed on each claim or republish and is how the reconciler detects items that are stuck.

The job itself moves `PENDING` → `COMPLETE` through `markCompleteIfAllItemsTerminal`. That single conditional update runs only when no item is outside `SUCCESS`/`ERROR`.

## Processing one item

`BulkUserJobItemRoleAssignmentService.processRoleAssignmentMessage`:

1. Load the item. If it is missing, skip.
2. Claim it `PUBLISHED → STARTED`, or carry on if it is already `STARTED` (redelivery after a crash). Otherwise skip.
3. If the message's job id, username or role does not match the saved row, mark `ERROR` / "System issue".
4. `rolesApiRateLimiter.acquire()`. This is a Guava `RateLimiter` at `application.bulk-jobs.throttling.api-permits-per-second` **per pod**. Prod sets 2.5 across 4 replicas and dev sets 5 across 2, about 10 calls per second overall (`helm_deploy/values-*.yaml`).
5. Audit `BULK_USER_ROLES_ASSIGN_ROLE_ATTEMPT`, then call `UserRolesService.addRolesToUserAsSystem(USERNAME, [ROLECODE], "NWEB")`. This calls NOMIS `POST /users/{username}/roles?caseloadId=NWEB` with the **system** client-credentials token.
6. Results:
   - Success → audit `..._SUCCESS`, then `SUCCESS`.
   - HTTP 404 → `..._FAILURE`, `ERROR` "User not found".
   - HTTP 409 → `..._REDUNDANT`, `SUCCESS`, because the user already has the role.
   - Any other error → `..._FAILURE`, `ERROR` "System issue".
7. Call `reconcileBulkJob(jobId)`, which may complete the job.

The success audit event is sent **before** the status is marked `SUCCESS`. If auditing fails, the item is still `STARTED` and can be processed again consistently (comment in the source).

## Reconciliation

`BulkUserJobReconciler.reconcileIncompleteJobs` runs every `application.bulk-jobs.reconciliation-interval` (`PT5M`, also the initial delay). For each job that is not `COMPLETE` it calls `reconcileBulkJob`, which:

- republishes `CLAIMED` items whose `claimed_at` is older than `stale-claimed-threshold` (`PT1H`), restoring the old `claimed_at` if publishing fails;
- processes `CREATED` items of jobs requested more than the threshold ago (covers the case where the after-commit publish of the job event failed: `BulkUserJobService.publishAfterCommit` logs and swallows that error so the caller still gets the job id);
- republishes `PUBLISHED` items whose `claimed_at` is older than the threshold;
- marks the job `COMPLETE` if all items are terminal.

The reconciler has no distributed lock, so every pod runs it. The compare-and-set updates make this safe.

## Results download

`GET /bulk-jobs/user-role-additions/{id}/download` streams `userId,roleCode,status,reason` rows from `streamByBulkUserJobId` inside a transaction. It throws `BulkUserJobNotFoundException` if the job is unknown and `BulkUserJobNotCompleteException` until the job is `COMPLETE` with only terminal items. `config/ManageUsersApiExceptionHandler.kt` maps `BulkUserJobNotCompleteException` to 400 and `BulkUserJobNotFoundException` (an `EntityNotFoundException`) to 404. Both are thrown inside the `StreamingResponseBody`. Whether the handler still applies once streaming has begun was not checked in the tests.

## Configuration

| Property (`application.bulk-jobs.*`) | Default | Meaning |
|---|---|---|
| `stale-claimed-threshold` | `PT1H` | Age after which CLAIMED/PUBLISHED/CREATED items are retried |
| `reconciliation-interval` | `PT5M` | Reconciler fixed delay |
| `throttling.api-permits-per-second` | `5` | Per-pod NOMIS call rate |
| `throttling.max-concurrent-messages` | `3` | Item listener concurrency |
| `throttling.max-messages-per-poll` | `3` | Must be ≤ max-concurrent-messages |
| `throttling.large-batch-warning-threshold` | `5000` | Telemetry warning only; must be > 0 |

See [Data model](data-model.md) for the tables and [Flows](flows.md) for the end-to-end sequence.
