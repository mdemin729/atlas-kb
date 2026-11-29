---
title: Audit logging
summary: How create, update and delete actions on mailboxes are recorded in audit_log_entries with field-level diffs and the calling username.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/mailboxregisterapi/audit/AuditLog.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/mailboxregisterapi/audit/AuditLogEntry.kt
  - src/main/resources/migration/common/V3__Create_Audit_Log_Entries.sql
---

# Audit logging

`AuditLog` (`audit/AuditLog.kt`) is a Spring service used by every controller. Entities implement `AuditableEntity` (`auditableSubjectId`, `auditableSubjectType`, `auditableFields`).

| Method | Action | Stored `updates` |
|---|---|---|
| `logCreationOf` | `CREATE` | `{field: [null, newValue]}` for non-empty diffs |
| `logUpdatesTo(initial, updated)` | `UPDATE` | `{field: [old, new]}` only for changed fields |
| `logDeletionOf` | `DELETE` | none |

- `username` is `SecurityContextHolder...authentication.principal as String`, unless passed explicitly. This assumes the JWT principal is a string (the HMPPS Kotlin starter's behaviour); not verified further here.
- Rows are written with `saveAndFlush` in their own `@Transactional` method, **separate from the service transaction** of the mailbox change, so an audit write failure after the mailbox change does not roll the change back.
- On update the controller fetches the entity first (`getMailboxById`) and then updates; the "initial" object is the managed entity that is mutated in place, so the diff relies on how JPA hands back the instance. Tests in `src/test/kotlin/audit` cover create/update/delete.
- On delete, the entry is logged with a stub entity (`LocalDeliveryUnitMailbox(id = id)`), so only the id and type are recorded.
- No API endpoint exposes the audit log; `AuditLog.entriesRegarding` is used by tests/internal code only.

Table `audit_log_entries`: `id`, `action`, `subject_type`, `subject_id`, `username`, `updates` (jsonb), `created_at`. See [Data model](../data-model.md).
