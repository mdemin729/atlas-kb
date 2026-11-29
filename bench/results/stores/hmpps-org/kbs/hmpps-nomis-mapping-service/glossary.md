---
title: Glossary
summary: Domain terms used in the mapping service - NOMIS, DPS, mapping, label, migration, offenderNo, TAP, CSIP, CSRA, core person and related names.
order: 70
sources:
  - README.md
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/alerts/AlertMapping.kt
  - src/main/resources/application.yml
---

# Glossary

| Term | Meaning |
|---|---|
| NOMIS | The legacy prison case-management database whose records are being synchronised or migrated to newer services. |
| DPS | Digital Prison Services: the newer HMPPS services that receive the data (locations service, alerts, etc.). |
| Mapping | A row pairing a NOMIS identifier with a DPS identifier; the only thing this service stores. |
| `offenderNo` | Prisoner number (NOMIS offender id), used to group per-prisoner mappings. |
| Booking id / sequence | NOMIS composite keys (`nomisBookingId` plus a sequence such as `nomisAlertSequence`, `nomisSentenceSequence`). |
| `label` | Migration batch identifier (ISO timestamp) on a row created by a migration; used to list and count a migration's mappings. |
| `mappingType` | Origin of a mapping: `MIGRATED`, `DPS_CREATED` or `NOMIS_CREATED` (alerts; other domains have equivalent enums). |
| Synchronisation | Ongoing two-way copying of changes between NOMIS and DPS; role `NOMIS_MAPPING_API__SYNCHRONISATION__RW`. |
| Repair resource | Endpoints such as `CorePersonAddressContactRepairResource` that fix mappings after a data problem. |
| TAP | Temporary absence (`/mapping/taps/**`, tables `temporary_absence_*`). |
| CSIP | Challenge, Support and Intervention Plan. |
| CSRA | Cell Sharing Risk Assessment. |
| Core person | The core-person record (address, contact, alias, identifier, religion) separate from the contact-person domain. |
| Contact person | Prisoner contacts (people and their addresses, phones, restrictions). |
| VSIP | Visits identifier used in `/mapping/visits/vsipId/{vsipId}`; expansion not stated in the repository. |
| ShedLock | Library giving cluster-wide locking for `@Scheduled` jobs. |
