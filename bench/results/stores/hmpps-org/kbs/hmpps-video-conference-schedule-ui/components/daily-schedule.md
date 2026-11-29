---
title: Daily schedule component
summary: How the daily video-conference schedule page, filters, CSV download and movement slips are built by merging Activities, Book A Video Link, Official Visits and Prisoner Search data.
order: 20
sources:
  - server/routes/journeys/dailySchedule/index.ts
  - server/routes/journeys/dailySchedule/handlers/dailyScheduleHandler.ts
  - server/services/scheduleService.ts
  - server/services/appointmentService.ts
  - server/routes/journeys/dailySchedule/handlers/movementSlips.ts
  - server/routes/journeys/dailySchedule/handlers/downloadCsvHandler.ts
---
# Daily schedule component

Mounted at `/` by `server/routes/index.ts`; this is the landing page.

## Routes

| Method & path | Handler | Purpose |
|---|---|---|
| GET `/` | `DailyScheduleHandler` | Schedule for `?date=` (default today) and `?status=ACTIVE\|CANCELLED`; renders `dailySchedule` or `cancelledAppointments` view |
| POST `/` | same | Saves filters (`wing`, `appointmentType`, `period`, `appointmentLocation`, `courtOrProbationTeam`) into the session, redirects to Referrer |
| GET `/clear-filter` | `ClearFilterHandler` | Clears session filters |
| GET `/select-date` , POST | `SelectDateHandler` | Date picker |
| GET `/download-csv` | `DownloadCsvHandler` | CSV `daily-schedule[-cancelled]-yyyy-MM-dd.csv`; adds a "Pick-up time" column when the prison has `pickUpTime` |
| GET `/movement-slips` | `MovementSlipsHandler` | Printable slips per prisoner; redirects to `/` for dates before today |

## How the schedule is built (`ScheduleService.getSchedule`)

1. In parallel: Activities and Appointments search (appointments whose category code starts `VL`), Book A Video Link `/schedule/prison/{id}` (including cancelled), and Official Visits (only if `FEATURE_INCLUDE_OFFICIAL_VISITS`).
2. Fetch prisoners via Prisoner Search by prisoner number, and cells-by-wing from reference data.
3. Each appointment is matched to a BVLS booking when status, prisoner number, start/end time and `dpsLocationId` all equal and type code is `VLB` or `VLPM` (`matchBvlsAppointmentTo`).
4. Compute tags: `NEW`, `UPDATED` (time windows around 15:00/10:00 cut-offs), `LINK_MISSING`, `PIN_PROTECTED`, `CHECK_AVAILABILITY`.
5. Apply filters, keep items matching the requested status, group by `videoBookingId` (or appointment id + prisoner number) and sort by start time.
6. Prisoner shown as "Out of prison" if `prisoner.prisonId` differs from the user's active caseload. Only alerts listed in `RELEVANT_ALERTS` (HA, PEEP, XEL, XCU, XSA, XRF, RKS) are surfaced.
7. `cancelledBy` is resolved through Manage Users API; BVLS cancellations by `auth` source users display "External user".

Official visits link to `config.officialVisitsUrl/view/visit/{id}` only for users with role `OFFVIS_VIEW_ONLY` or `OFFVIS_MANAGE`.

## Movement slips

Appointment type codes used: `VLAP` another prison, `VLB` court, `VLLA` legal, `VLOO` other official, `VLOV` official visit, `VLPA` parole, `VLPM` probation. Pick-up time = first start time minus `prison.pickUpTime` minutes.
