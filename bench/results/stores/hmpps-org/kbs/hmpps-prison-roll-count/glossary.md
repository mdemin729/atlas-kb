---
title: Glossary
summary: Domain terms used in the roll count app: roll, caseload, CSWAP, ADM/TRN/CRT/TAP/REL codes, resi location service, landing, spur.
order: 70
sources:
  - server/controllers/establishmentRollController.ts
  - server/services/establishmentRollService.ts
  - server/data/prisonerSearchClient.ts
---

# Glossary

| Term | Meaning (as used in code) |
| --- | --- |
| Roll / roll count | Number of prisoners held in an establishment, broken down by wing/landing/cell |
| Unlock roll | `numUnlockRollToday` – roll at the start of the day |
| Caseload | A prison the user can work in; `activeCaseLoadId` scopes all queries |
| Wing / spur / landing / cell | Location hierarchy (wing → landing → cell, or wing → spur → landing) |
| Resi location service | Locations Inside Prison API; active per prison when `resiLocationServiceActive === 'ACTIVE'` |
| Working capacity vs max capacity | Capacity used for beds available; max is fallback for legacy NOMIS data |
| CSWAP | Cell location code for prisoners with no cell allocated (`/no-cell-allocated`) |
| ADM | Admission movement type (new admission) |
| TRN | Transfer |
| CRT | Court movement |
| TAP | Temporary absence |
| REL | Release |
| En route | Prisoners due to arrive but not yet arrived |
| In reception | Arrived but not yet assigned a cell |
| Overnights | Out (court or temporary absence) with last movement before today |
| CSRA | Cell sharing risk assessment value shown per prisoner |
| `eRollRebuild` | Feature flag `FLAG_E_ROLL_REBUILD` |
| DPS | Digital Prison Services, the family of HMPPS prison apps |
