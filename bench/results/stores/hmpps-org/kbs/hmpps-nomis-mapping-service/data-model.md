---
title: Data model
summary: The mapping database - one table per mapped entity type with NOMIS and DPS key columns, label/mapping_type metadata, Flyway migration naming and an example schema.
order: 40
sources:
  - src/main/resources/db/migration/V1_37__alert.sql
  - src/main/resources/db/migration/V1_42__alert_prisoner_number.sql
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/alerts/AlertMapping.kt
  - src/main/resources/application.yml
---

# Data model

The database holds only identifier mappings. It has no relationships between tables in the usual sense: each domain keeps its own `*_mapping` table pairing a NOMIS key (often a composite such as booking id + sequence, or an offender number) with a DPS id (usually a UUID string).

## Common shape

Taking `alert_mapping` (`V1_37__alert.sql`) as the pattern:

```mermaid
erDiagram
  alert_mapping {
    varchar dps_alert_id PK
    bigint nomis_booking_id
    bigint nomis_alert_sequence
    varchar offender_no
    varchar label
    varchar mapping_type
    timestamptz when_created
  }
  alert_prisoner_mapping {
    varchar offender_no
    int count
    varchar label
    varchar mapping_type
    timestamptz when_created
  }
  alert_mapping }o--|| alert_prisoner_mapping : "grouped by offender_no (logical)"
```

- Primary key is the DPS id; a unique constraint covers the NOMIS key (`alert_mapping_nomis_id_unique`).
- `label` holds the migration identifier (ISO timestamp of the batch) and is indexed; `mapping_type` is an enum stored as text (`MIGRATED`, `DPS_CREATED`, `NOMIS_CREATED` for alerts). `when_created` is indexed.
- `alert_prisoner_mapping` records, per offender, how many alerts were mapped (`AlertMappingService.createMappings`). The foreign-key-ness is logical; the constraint is not verified here.
- Entities are Kotlin data classes implementing `Persistable` with an `isNew` flag, because ids are supplied by callers.

## Tables by domain (from `CREATE TABLE` in migrations)

| Domain | Tables |
|---|---|
| Visits / rooms | `visit_id`, `room_id`, `visit_slot_mapping`, `visit_time_slot_mapping`, `official_visit_mapping`, `visitor_mapping`, `visit_balance_mapping`, `visit_balance_adjustment_mapping` |
| Activities / appointments | `activity_mapping`, `activity_schedule_mapping`, `activity_migration_mapping`, `allocation_migration_mapping`, `appointment_mapping` |
| Adjudications | `adjudication_mapping`, `adjudication_hearing_mapping`, `adjudication_punishment_mapping` |
| Sentencing | `sentence_adjustment_mapping`, `sentencing_adjustment_mapping`, `court_case_mapping`, `court_appearance_mapping`, `court_charge_mapping`, `sentence_mapping`, `sentence_term_mapping`, `court_appearance_recall_mapping`, `court_case_prisoner_migration` |
| Incidents / CSIP / CSRA | `incident_mapping`, `csip_mapping`, `csip_factor_mapping`, `csip_plan_mapping`, `csip_interview_mapping`, `csip_review_mapping`, `csip_attendee_mapping`, `csip_prisoner_mapping`, `csra_mapping` |
| Alerts, case notes, locations, incentives, non-associations | `alert_mapping`, `alert_prisoner_mapping`, `case_note_mapping`, `location_mapping`, `incentive_mapping`, `non_association_mapping` |
| Contact person | `person_mapping`, `person_address_mapping`, `person_phone_mapping`, `person_email_mapping`, `person_employment_mapping`, `person_identifier_mapping`, `person_restriction_mapping`, `person_contact_mapping`, `person_contact_restriction_mapping`, `prisoner_restriction_mapping`, `contact_person_profile_detail_migration_mapping` |
| Core person | `core_person_mapping`, `core_person_address_mapping`, `core_person_phone_mapping`, `core_person_email_address_mapping`, `core_person_contact_mapping`, `core_person_address_usage_mapping`, `core_person_religion_mapping`, `offender_alias_mapping`, `offender_identifier_mapping`, `identifying_mark_mapping`, `identifying_mark_image_mapping`, `core_person_migration_alias_identifier` |
| Corporate | `corporate_mapping`, `corporate_address_mapping`, `corporate_address_phone_mapping`, `corporate_phone_mapping`, `corporate_email_mapping`, `corporate_web_mapping` |
| Finance | `transaction_mapping`, `prisoner_balance_mapping`, `prison_balance_mapping`, `advance_mapping`, `scheduled_payment_mapping` |
| Movements | `temporary_absence_*` (application, schedule, movement, address, migration), `court_schedule_mapping`, `court_movement_mapping`, `court_scheduler_migration`, `transfer_schedule_mapping`, `transfer_movement_mapping`, `transfer_scheduler_migration`, `person_location_*` and `prisoner_location_*` tables (booking, movement, migration) |
| Other | `staff_mapping`, `property_container_mapping`, `bed_assignment_mapping`, `profile_mapping`, `prison_person_migration_mapping` |

Some tables were later dropped or renamed by later migrations (for example `V1_122__remove_visit_balance.sql`, `V1_124__remove_temporary_absence_app_multi.sql`, `V1_148__remove_core_person_religions_mapping.sql`, `V1_145__property_drop_offender.sql`); read the migration sequence for the current state rather than relying on the list above.

## Migrations

- Flyway scripts in `src/main/resources/db/migration/`. Early versions are `V1_<n>__<name>.sql`; from 2026 they are date-versioned (`V2026.10.05.1__core_person_contact.sql`, `V2026.11.09.2__core_person_migration_alias_identifier.sql`).
- Flyway connects over JDBC (`spring.flyway.url` with `sslmode=verify-full`) on start-up; the application uses R2DBC with SSL and a root cert at `/home/appuser/.postgresql/root.crt`.
- Tests and CI use PostgreSQL 18 (Testcontainers or `docker-compose.yml` service `mapping-db`, database/user/password `mapping`).
