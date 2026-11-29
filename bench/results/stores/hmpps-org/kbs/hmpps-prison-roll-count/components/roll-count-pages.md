---
title: Roll count pages
summary: How the controller, EstablishmentRollService and MovementsService build each roll-count page, including filters, sorting, pagination and arrival-type inference.
order: 30
sources:
  - server/controllers/establishmentRollController.ts
  - server/services/establishmentRollService.ts
  - server/services/movementsService.ts
  - server/utils/movementType.ts
  - server/data/prisonerSearchClient.ts
---

# Roll count pages

## Pages and data sources

| Route | Controller method | Main data |
| --- | --- | --- |
| `/`, `/locations/` | `getEstablishmentRoll` | roll count from Locations API or Prison API |
| `/wing/:wingId/landing/:landingId` | `getEstablishmentRollForLanding` | wing roll count + prisoners per cell |
| `/in-today` | `getInToday` | Prison API movements in + Prisoner Search |
| `/out-today` | `getOutToday` | Prison API movements out + Prisoner Search |
| `/en-route` | `getEnRoute` | Prison API `/enroute` + Prisoner Search |
| `/in-reception` | `getInReception` | Prison API in-reception |
| `/no-cell-allocated` | `getUnallocated` | Prisoner Search `cellLocation IN CSWAP` + cell history |
| `/overnights` | `getOvernights` | Prisoner Search ACTIVE OUT with CRT/TAP |
| `/total-currently-out`, `/:livingUnitId/currently-out` | `getTotalCurrentlyOut`, `getCurrentlyOut` | Prison API or Locations API |

## Roll count service

`EstablishmentRollService.getEstablishmentRollCounts` maps the upstream roll count into `todayStats` (`unlockRoll`, `inToday`, `outToday`, `currentRoll`, `unassignedIn`, `enroute`, `noCellAllocated`, `overnights`), `totals` and `wings`. `getLandingRollCounts` supports wing → landing and wing → spur → landing hierarchies, computes `bedsAvailable` (working capacity when the residential service is active or `workingCapacity > 0`, otherwise `maxCapacity`, minus `bedsInUse`) and sorts by `cellLocationCode`, `bedsAvailable` or `csra`. For non-resi prisons it falls back to `getPrisonersInPrison` because wing IDs may be invalid for `/prisoner-locations/id/{id}`.

## Movements service

Each list enriches movements with prisoner details (`getPrisonersById`) and alert flags via `dpsShared.getAlertFlagLabelsForAlerts`. `currentStatus` is `IN`/`OUT`: a prisoner whose `inOutStatus` is `IN` but whose `prisonId` differs from the caseload is shown `OUT`; `TRN` and `UAL` map to `OUT`.

### Arrival type inference (`/in-today`)

Prison API reports `ADM` for some transfers. For `ADM` movements the service fetches movement history (`POST /api/movements/offenders`, `latestOnly=false`), matches the specific movement by booking, direction, type, date and time, and calls `getEffectiveArrivalType` (`server/utils/movementType.ts`): if the last two movements include `TRN` and `ADM`, or an ADM reason text contains "transfer", the arrival is `TRN`. Filters map `ADM`→New admissions, `TRN`→Transfers in, `CRT`/`TAP`→Returns.

### Departure type (`/out-today`)

`departureTypeCode` is the movement's `movementType` or, if there is exactly one unambiguous matching history row, that row's type. Filters: `TAP` temporary absence, `CRT` at court, `REL` released, `TRN` transferred out. The "going to" value is `toAddress`, else the history row's `toAgencyDescription`/`toCity`.

## Filtering and pagination

Filter state lives in query strings (`arrivalType`, `departureType`, `sort`, `direction`, `page`). Counts in the stat cards are computed from the unfiltered list; the table is filtered then sliced in memory by `config.envPageSize` (`PAGE_SIZE`, default 5). `getSortParam` encodes sort as `key&direction=dir`, which services split again.

## Access to actions

`/no-cell-allocated` sets `userCanAllocateCell` when the user has `Role.CellMove` (`server/enums/role.ts`).
