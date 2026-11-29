---
title: Mapping REST resources by domain
summary: Catalogue of the controller base paths (/mapping/**, /api/**) grouped by domain, with security roles and the common endpoint conventions.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/api/PublicApiResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/alerts/AlertsMappingResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/resource/VisitMappingResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/movements/taps/schedule/TapScheduleResource.kt
---

# Mapping REST resources by domain

Each `*Resource.kt` class is a `@RestController` for one domain. Almost all are protected by class-level `@PreAuthorize("hasRole('NOMIS_MAPPING_API__SYNCHRONISATION__RW')")`. Only `PublicApiResource` also admits the narrower read roles.

## Base paths

| Domain | Base path(s) | Source |
|---|---|---|
| Alerts | `/mapping/alerts` | `alerts/AlertsMappingResource.kt` |
| Case notes | `/mapping/casenotes` | `casenotes/CaseNotesMappingResource.kt` |
| Bed assignments | `/mapping/bed-assignments` | `bedassignment/BedAssignmentMappingResource.kt` |
| Incidents | `/mapping/incidents` | `incidents/IncidentMappingResource.kt` |
| CSIP | `/mapping/csip`, `/mapping/csip/{attendees,factors,interviews,plans,reviews}` | `csip/**` |
| CSRA | `/mapping/csras` | `csra/CsraMappingResource.kt` |
| Court sentencing | `/mapping/court-sentencing` | `courtsentencing/CourtSentencingMappingResource.kt` |
| Staff | `/mapping/staff` | `staff/StaffMappingResource.kt` |
| Property | `/mapping/property` | `property/PropertyContainerMappingResource.kt` |
| Non-associations | `/mapping/non-associations` | `resource/NonAssociationsMappingResource.kt` |
| Visit balance adjustment | `/mapping/visit-balance-adjustment` | `visitbalances/` |
| Official visits, visit slots | `/mapping/official-visits`, `/mapping/visit-slots` | `officialvisits/` |
| Contact person | `/mapping/contact-person` | `contactperson/ContactPersonMappingResource.kt` |
| Corporate | `/mapping/corporate` | `corporate/CorporateMappingResource.kt` |
| Core person | `/mapping/core-person` (address, contact), `/mapping/core-person/{alias,identifier}`, `/mapping/core-person/merge`, `/mapping/core-person-religion` | `coreperson/**` |
| Core person migrations and repair | `/mapping/core-person/address-contact-migration`, `/mapping/core-person/alias-identifier-migration`, `/mapping/core-person/address-contact`, `/mapping/core-person/alias-identifier` | `*MigrationAddressContactResource`, `*RepairResource` |
| Finance | `/mapping/transactions`, `/mapping/prisoner-balance`, `/mapping/prison-balance`, `/mapping/advances`, `/mapping/scheduled-payments` | `finance/**` |
| Temporary absences (TAPs) | `/mapping/taps`, `/mapping/taps/{application,schedule,movement}` | `movements/taps/**` |
| Court scheduler | `/mapping/court-scheduler`, `/mapping/court-scheduler/{schedule,movement}` | `movements/court/**` |
| Transfer scheduler | `/mapping/transfer-scheduler`, `/mapping/transfer-scheduler/{schedule,movement}` | `movements/transfer/**` |
| Person location | `/mapping/person-location`, `/mapping/person-location/{booking,movement}` | `movements/personlocation/**` |
| Legacy (base `/`) | `/mapping/visits`, `/prison/{prisonId}/room-mappings`, activities, appointments, adjudications, hearings, punishments, incentives, locations, sentencing adjustments, allocations | `resource/*Resource.kt` (e.g. `VisitMappingResource.kt:40`) |
| Public lookup | `/api/locations/...`, `/api/sentences/...` | `api/PublicApiResource.kt` |

The exact sub-paths of each domain were not enumerated for every controller; open the resource class (they carry Swagger annotations) or the dev Swagger UI for the full list.

## Conventions seen across controllers

- `POST <base>` creates a mapping, returns 201; a duplicate returns 409 with error code 1409 (`AlertsMappingResource`).
- `GET <base>/nomis-...` and `GET <base>/dps-...` look up by either side; missing returns 404 (`NotFoundException`).
- `DELETE <base>/dps-...-id/{id}` removes one mapping; legacy controllers also have `DELETE /mapping/visits` (all) and `.../migration-id/{migrationId}`.
- `GET .../migration/migration-id/{migrationId}` style endpoints return a `Page` of mappings for one migration `label`.
- Per-prisoner endpoints (`PUT`/`POST` with `offenderNo`) replace all of a prisoner's mappings in one transaction (`AlertMappingService.replaceMappings`, `createMappings`), with variants for merges (`replaceMappingsAfterMerge`).
- `GET /mapping/visits/migrated/latest` returns the most recent migrated visit mapping (`VisitMappingResource.kt:146`).

## Public lookup API

`PublicApiResource` (`/api`) accepts `ROLE_NOMIS_DPS_MAPPING__LOCATIONS__R` or `ROLE_NOMIS_MAPPING_API__SYNCHRONISATION__RW` for locations, and `ROLE_NOMIS_DPS_MAPPING__SENTENCE__R` or the sync role for sentences:

- `GET /api/locations/nomis/{nomisLocationId}`, `POST /api/locations/nomis` (bulk, list of Long)
- `GET /api/locations/dps/{dpsLocationId}`, `POST /api/locations/dps` (bulk, list of String)
- `GET /api/sentences/nomis/booking-id/{nomisBookingId}/sentence-sequence/{nomisSentenceSequence}`
- `POST /api/sentences/nomis` (bulk, list of `{nomisBookingId, nomisSentenceSequence}`)
