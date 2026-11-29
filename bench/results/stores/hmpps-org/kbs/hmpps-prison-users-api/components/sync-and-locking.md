---
title: Sync, reconciliation and locking
summary: How NOMIS user data is upserted and deleted via /sync, verified via /reconciliation, and how SyncLockTemplate serialises all writes per legacyStaffId.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/prisonusersapi/service/SyncService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/prisonusersapi/service/SyncLockTemplate.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/prisonusersapi/service/ReconciliationService.kt
---

# Sync, reconciliation and locking

## Responsibility

`SyncService` makes this database mirror NOMIS for one staff member at a time. `PUT /sync/user/{legacyStaffId}` carries the entire desired state (`PrisonUserSyncRequest`: user, emails, accounts, each with roles, accessible caseloads, administration caseloads and member caseloads). The service computes differences and applies them; it is a declarative full replace, not a patch.

## Sync algorithm (`SyncService.processSyncUser`)

1. Find user by `legacyStaffId`; update name/status/modified fields, or create a new `User`.
2. Emails: delete those not in the request, create new ones, recreate existing ones whose `isPrimary` changed. Primary is decided by `PrimaryEmailDetector`.
3. Accounts: delete accounts not in the request; verify every referenced caseload exists (otherwise `CaseloadNotFoundException` → 404); `activeCaseloadId` must be among that account's `caseloads` (otherwise `ActiveCaseloadNotInUserAccessibleCaseloadsException` → 400).
4. Per account: upsert scalar fields, then diff `user_roles` and `user_accessible_caseloads` (delete absent, add new; existing rows are not updated).
5. After flush, diff `user_caseload_administrators` and `user_caseload_members` across all accounts (delete absent, update changed, insert new).
6. Return `PrisonUserSyncResponse(userId, legacyStaffId)`.

`DELETE /sync/user/{legacyStaffId}` deletes the `User`; DB cascades remove emails, accounts and links. Unknown id gives 404.

## Reconciliation

`ReconciliationService.getPrisonUserForReconciliation` is read-only: loads the user, accounts, roles, administrator and member caseloads grouped by username and returns `PrisonUserReconciliationResponse` so a client can compare against NOMIS.

## Locking (`SyncLockTemplate`)

```mermaid
sequenceDiagram
  participant c as Caller (service)
  participant l as SyncLockTemplate
  participant db as sync_lock table
  c->>l: execute(legacyStaffId, block)
  loop until acquired or max-wait-ms
    l->>db: insert row (legacy_staff_id, locked_at, locked_by)
    alt duplicate key
      l->>l: sleep retry-backoff-ms
    end
  end
  l->>c: run block
  Note over l,db: row deleted in afterCompletion of the surrounding transaction
```

- Acquisition is an insert via `SyncLockRepository.acquire`; `DataIntegrityViolationException` means someone else holds it.
- Defaults: backoff 50 ms, max wait 5000 ms (`sync.lock.*`). Timeout raises `SyncLockAcquisitionTimeoutException`, mapped to HTTP 409.
- When a transaction is active, release is registered with `TransactionSynchronization.afterCompletion`, so the lock outlives the commit/rollback; otherwise it is released in `finally`.
- `UserService` write methods first resolve `legacyStaffId` from the username, then run under the same lock, so UI edits and sync cannot interleave for one person.
- Stale locks left by a crashed pod are not cleaned up in the code read; no expiry logic was found in `SyncLockTemplate`.
