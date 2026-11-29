---
title: Glossary
summary: Domain terms used in hmpps-person-location-api - custodial series, episode, stay, journey, movement interval, NOMS number, DPS vs NOMIS, outbox.
order: 90
sources:
  - src/main/resources/db/schema/V0_1__initial_schema.sql
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/persistence/ProjectedTimeline.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/sync/ReconciliationController.kt
---

# Glossary

| Term | Meaning |
|---|---|
| HMPPS | His Majesty's Prison and Probation Service |
| DPS | Digital Prison Services, the modern platform; `DataSource.DPS` |
| NOMIS | Legacy prison case management system; `DataSource.NOMIS`; source of synced data |
| NOMS number / `personIdentifier` | Prisoner identifier (max 7 chars), carried as `PersonReference` type `NOMS` |
| Custodial series | One NOMIS booking (`legacy_id` = booking id); groups movements |
| External movement | A single ARRIVAL or DEPARTURE with time, origin, destination, reason; `legacy_id` is `bookingId_sequence` |
| Movement interval | Time range between a movement and the next; non-overlapping per person |
| Custodial episode / period of custody | A continuous span in custody; API calls it `PeriodOfCustody` |
| Prison stay | Time at one prison within an episode |
| External journey | Travel between locations: ADMISSION, COURT_APPEARANCE, TEMPORARY_ABSENCE, TRANSFER, RELEASE |
| UAL | Unlawfully at large (abscond/escape); keeps the episode open with `UNLAWFULLY_AT_LARGE` |
| Repair | Request to `prisoner-nomis-migration` to re-send a person's data |
| Resync | Bulk replace of a person's data from NOMIS |
| Reconciliation | Comparison view returning expected legacy IN/OUT/TRN and ACTIVE status |
| Domain event | HMPPS-wide event on SNS topic `hmppseventtopic` |
| Internal event | Refresh message on SQS queue `internalevents` |
| Outbox | Table `hmpps_domain_event` holding events pending publication |
