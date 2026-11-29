---
title: Data model
summary: PostgreSQL tables for LDU mailboxes, OMU mailboxes, probation teams and audit log entries, with Flyway migrations.
order: 40
sources:
  - src/main/resources/migration/common
  - src/main/kotlin/uk/gov/justice/digital/hmpps/mailboxregisterapi/mailboxes
  - src/main/kotlin/uk/gov/justice/digital/hmpps/mailboxregisterapi/audit/AuditLogEntry.kt
---

# Data model

```mermaid
erDiagram
    local_delivery_unit_mailboxes ||--o{ probation_teams : "local_delivery_unit_mailbox_id"
    local_delivery_unit_mailboxes {
        uuid id
        string unit_code
        string area_code
        string email_address
        string country
        string name
    }
    probation_teams {
        uuid id
        string team_code
        string email_address
        uuid local_delivery_unit_mailbox_id
    }
    offender_management_unit_mailboxes {
        uuid id
        string email_address
        string name
        string prison_code
        string role
    }
    audit_log_entries {
        uuid id
        string action
        string subject_type
        uuid subject_id
        string username
        jsonb updates
    }
```

`audit_log_entries.subject_id` is not a foreign key; it refers by value to any of the three mailbox tables (`subject_type` names the entity class).

## Migrations

Flyway runs at startup (`spring.flyway.locations: classpath:/migration/postgresql,/migration/common`). Only `common` exists in the repo.

| File | Purpose |
|---|---|
| `V1__Create_Local_Delivery_Unit_Mailboxes.sql` | LDU table |
| `V2__Create_Offender_ManagementUnit_Mailboxes.sql` | OMU table |
| `V3__Create_Audit_Log_Entries.sql` | Audit table |
| `V4__Add_Primary_Keys.sql` | Primary keys |
| `V5__Create_Probation_Teams.sql` | Probation teams with FK `fk_local_delivery_unit_mailbox` |
| `V6__Add_Unit_Code_Constraint.sql` | Unique constraint on LDU unit code |

Hibernate does not generate DDL (`ddl-auto: none`). Tests use H2 with reset SQL in `src/test/resources/test_data`.
