---
title: Glossary
summary: Domain terms and codes used in the video conference schedule UI (BVLS, DPS, caseload, appointment type codes, periods).
order: 60
sources:
  - server/services/scheduleService.ts
  - server/routes/journeys/dailySchedule/handlers/movementSlips.ts
  - server/services/roomAvailabilityService.ts
---
# Glossary

| Term | Meaning |
|---|---|
| BVLS | Book A Video Link service; its API is `Book A Video Link API` |
| DPS | Digital Prison Services; this UI embeds DPS header/footer components |
| Caseload / `activeCaseLoadId` | The prison the user is currently working in; scopes all data |
| Period | `AM`, `PM`, `ED` (evening) time slots |
| `VLB`, `VLPM`, `VLAP`, `VLLA`, `VLOO`, `VLOV`, `VLPA` | Appointment categories: court, probation meeting, another prison, legal, other official, official visit, parole |
| `VLB_COURT_MAIN`, `VLB_COURT_PRE`, `VLB_COURT_POST`, `VLB_PROBATION` | BVLS appointment types for hearing, pre-hearing, post-hearing, probation |
| Movement slip | Printable per-prisoner note of appointments and pick-up time |
| Pick-up time | Minutes before first appointment the prisoner is collected, from the prison config |
| Tags | `NEW`, `UPDATED`, `LINK_MISSING`, `PIN_PROTECTED`, `CHECK_AVAILABILITY` shown on schedule rows |
| Room availability checker | Feature showing free/booked video rooms (daily, weekly, timeline variants) |
