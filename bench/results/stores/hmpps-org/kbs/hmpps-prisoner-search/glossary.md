---
title: Glossary
summary: Domain and project-specific terms used in hmpps-prisoner-search - NOMIS, NOMS number, domain events, DLQ, CSRA, restricted patient, active vs full refresh and more.
order: 90
sources:
  - README.md
  - hmpps-prisoner-search-indexer/PrisonerUpdates.md
  - hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/listeners/PopulateIndexListener.kt
---

# Glossary

| Term | Meaning |
|---|---|
| NOMIS | The prison service's offender management system; source of truth for booking data, reached through Prison API and the NOMIS prisoner API |
| Prisoner number / NOMS number / offenderNo | Identifier like `A1234AA` (regex `[a-zA-Z][0-9]{4}[a-zA-Z]{2}`); the OpenSearch document id |
| Booking id | NOMIS booking identifier; when it changes for a prisoner, incentive and restricted patient data are re-fetched |
| Offender events | NOMIS change events (e.g. `OFFENDER_BOOKING-CHANGED`) delivered to the `offenderqueue` |
| Domain events | HMPPS-wide events on the `domainevents` SNS topic; this repo both consumes others' and publishes `prisoner-offender-search.prisoner.*` |
| DLQ | Dead letter queue; a cronjob returns messages to the main queue every 10 minutes |
| Full index refresh | `FULL_INDEX_REFRESH`: re-evaluates all prisoners in NOMIS |
| Active index refresh | `ACTIVE_INDEX_REFRESH`: same but only for active prisoners (`active = true` ID ranges) |
| Domain fields | Document fields owned by non-NOMIS sources (incentive, CSRA, restricted patient, alerts, complexity of need) |
| CSRA | Cell Sharing Risk Assessment rating; source switchable by `csra.from-csra-api` |
| Restricted patient | Prisoner in a secure hospital (`assignedLivingUnit.agencyId == "OUT"`); has supporting prison and discharge fields |
| Complexity of need | Level assigned to prisoners in women's prisons (and restricted patients) |
| PNC | Police National Computer number; canonicalised by `CanonicalPnc` |
| Diff categories | `DiffCategory` values listed in `categoriesChanged` on `prisoner.updated` events |
| T3 / dev | Pre-production environment recommended for local dependencies |
| SYSCON | The owning team ("syscon-devs") per queue names and ModSecurity tags |
