---
title: Data model
summary: PostgreSQL tables (shared form-builder database), Flyway migrations and the in-memory VIPER dataset used by the categorisation API.
order: 50
sources:
  - src/main/resources/db/migration/common/V1_0__existing.sql
  - src/main/resources/db/migration/common/V2_0__risk_profile.sql
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/model/entity
---

# Data model

The service connects to the `form-builder` PostgreSQL database that is shared with the Offender Categorisation web app (Hikari pool `cat-DB-CP`). JPA runs with `ddl-auto: none`; Flyway (`classpath:/db/migration/common`, `baselineOnMigrate: true`) manages DDL. `V1_0__existing.sql` mirrors the pre-existing schema using `create if not exists`; `V2_0__risk_profile.sql` is the only table clearly introduced by this service. Postgres enums referenced there (`cat_type_enum`, `review_reason_enum`, `security_referral_status_enum`) are not created in these migrations, so they must pre-exist (inferred from the SQL).

```mermaid
erDiagram
  form {
    int id PK
    bigint booking_id
    string offender_no
    string status
    int sequence_no
    jsonb form_response
    jsonb risk_profile
    string prison_id
    string cat_type
    string review_reason
  }
  risk_change {
    int id PK
    string offender_no
    jsonb old_profile
    jsonb new_profile
    string status
    string prison_id
  }
  security_referral {
    int id PK
    string offender_no UK
    string status
  }
  lite_category {
    bigint booking_id PK
    int sequence PK
    string offender_no
    string category
  }
  next_review_change_history {
    int id PK
    string offender_no
    date next_review_date
  }
  prisoner_risk_profile {
    string offender_no PK
    jsonb risk_profile
    timestamptz calculated_at
  }
  previous_profile {
    string offender_no PK
    string escape
    string soc
    string violence
  }
```

There are no foreign keys; tables relate through `offender_no` (NOMIS prisoner number) and `booking_id`.

| Table | Written by this service | Notes |
|---|---|---|
| `form` | Yes (security review, cancellation) | Unique `(booking_id, sequence_no)` and `(booking_id, nomis_sequence_no)`. Status values such as APPROVED, CANCELLED, CANCELLED_AFTER_RELEASE, security-back are constants in `FormEntity` |
| `risk_change` | Yes (`PrisonerRiskPoller`) | Status `NEW` rows are raised on material risk changes |
| `security_referral`, `lite_category`, `next_review_change_history` | Read only (SAR) | |
| `prisoner_risk_profile` | Yes | Latest computed profile per prisoner |
| `risk_profiler.previous_profile` | Read only (SAR) | Entity maps schema `risk_profiler`, legacy risk-profiler data; README says to create it via the legacy repo's `reset.sql` for local use. Not created by this repo's migrations |

VIPER scores are not in the database; see [Risk profiling](components/risk-profiling.md).
