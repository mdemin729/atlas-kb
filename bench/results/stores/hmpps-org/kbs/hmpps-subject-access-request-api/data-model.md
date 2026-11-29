---
title: Data model
summary: PostgreSQL tables, entity relationships, SAR status lifecycle and Flyway migration layout for the SAR API.
order: 30
sources:
  - src/main/resources/db/migration
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/models/SubjectAccessRequest.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/models/ServiceConfiguration.kt
---

# Data model

Storage is PostgreSQL (RDS) accessed through Spring Data JPA; H2 is used in tests. Schema is managed by Flyway (`spring.flyway.locations: classpath:db/migration,db/migration_{vendor}`, `baseline-on-migrate: true`). Report files are **not** stored here; only metadata and `objectUrl`. Files live in the external Document API keyed by the SAR id.

## Entity relationships

```mermaid
erDiagram
  subject_access_request ||--o{ request_service_detail : "services"
  service_configuration ||--o{ request_service_detail : "targets"
  service_configuration ||--o{ template_version : "has versions"
  service_configuration ||--o| template_version_health_status : "health"
  template_version ||--o{ request_service_detail : "rendered with"
  subject_access_request {
    uuid id PK
    text status
    date date_from
    date date_to
    text sar_case_reference_number
    text nomis_id
    text ndelius_case_reference_id
    text requested_by
    timestamp request_date_time
    timestamp claim_date_time
    int claim_attempts
    text object_url
    timestamp last_downloaded
  }
  request_service_detail {
    uuid id PK
    uuid subject_access_request_id FK
    uuid service_configuration_id FK
    text render_status
    uuid template_version_id FK
    timestamptz rendered_at
  }
  service_configuration {
    uuid id PK
    text service_name
    text label
    text url
    bool enabled
    bool template_migrated
    text category
    bool suspended
    timestamp suspended_at
    text team_slack_channel_id
  }
  template_version {
    uuid id PK
    uuid service_configuration_id FK
    text status
    int version
    text file_hash
    timestamp created_at
    timestamp published_at
  }
  template_version_health_status {
    uuid id PK
    uuid service_configuration_id FK
    text status
    timestamp last_modified
    timestamp last_notified
  }
```

Column lists for `service_configuration`, `template_version` and `template_version_health_status` are derived from entity classes and migrations V1_3, V1_11-V1_15, V1_18, V1_22; check those files for exact types.

## Tables

| Table | Purpose | Introduced |
|---|---|---|
| `subject_access_request` | One row per SAR. `services` column was dropped in V1_19 in favour of `request_service_detail` | `V1_0`, `V1_19` |
| `request_service_detail` | Per-service part of a SAR with `render_status` (`PENDING` default) and the template version used | `V1_19` |
| `service_configuration` | Registry of downstream services (name, label, URL, enabled, template-migrated, category PRISON or PROBATION, suspended, Slack channel) | `V1_3`, `V1_13`, `V1_18`, `V1_22` |
| `template_version` | Registered Mustache template versions per service: version number, SHA-256 `file_hash`, status, `published_at` | `V1_11`, `V1_12` |
| `template_version_health_status` | Latest HEALTHY or UNHEALTHY result of comparing a service's live template hash to the registered one, plus `last_notified` | `V1_14`, `V1_15` |
| `subject_access_request_archive` | Denormalised copy of SAR plus service plus template version, one row per (sar_id, service_id), unique constraint `sar_id_service_id_unique` | `V1_20`, `V1_21` |
| `prison_detail`, `location_detail`, `user_detail` | Local caches of prison names, location names (DPS and NOMIS ids) and username to last name, refreshed by scheduled jobs | `V1_1`, `V1_5`, `V1_2` |
| `backlog_request`, `service_summary` | Tables for a "backlog request" feature. Present in migrations (V1_6 to V1_10); no matching entity or repository appears in the main source listing, so their current use is not determined | `V1_6`-`V1_10` |
| `shedlock` | ShedLock distributed lock table | `V1_14` |

Dialect-specific migrations live in `db/migration_h2` and `db/migration_postgresql` (V1_4 auto ids, V1_7 backlog tables, V1_17 template-health ids). `src/main/resources/db/data/dev/V900_0__dev_services_configuration.sql` seeds dev service configuration; `scripts/db-data/create_*_services_configuration.sql` hold per-environment inserts.

## SAR status lifecycle

`Status` enum in `models/SubjectAccessRequest.kt`: `Pending`, `Completed`, `Errored`, `Cancelled`. "Overdue" is not stored; it is computed as Pending with `requestDateTime` older than the overdue threshold (default 12 h).

```mermaid
stateDiagram-v2
  [*] --> Pending: create or duplicate
  Pending --> Completed: complete (worker)
  Pending --> Errored: timeout after 48h
  Pending --> Cancelled: admin cancel
  Errored --> Pending: admin restart
  Completed --> [*]: archived after 7 days
  Errored --> [*]: archived after 7 days
```

Claiming does not change status; it sets `claimDateTime` and increments `claimAttempts`. Completing an `Errored` request deletes any stored document and returns 400. Archiving applies to any status once `requestDateTime` is older than 7 days (`ArchiveExpiredRequests.kt`).

## Conventions

- Add a new versioned migration rather than editing applied ones (`AGENTS.md`); keep the `migration_h2` variant in sync when SQL differs.
- Template body is never stored, only its hash. A new template upload deletes PENDING versions for the service first, then takes `max(version)+1` (`services/TemplateVersionService.kt:40`).
