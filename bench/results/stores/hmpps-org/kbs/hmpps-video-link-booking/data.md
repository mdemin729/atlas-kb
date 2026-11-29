---
title: Data ownership
summary: Which part owns booking, reference, preference and room data, which parts hold only session state, and how booking data propagates to other systems.
order: 50
sources:
  - hmpps-book-a-video-link-api/data-model.md
  - hmpps-book-a-video-link-api/architecture.md
  - hmpps-book-a-video-link-ui/architecture.md
  - hmpps-video-conference-schedule-ui/architecture.md
---

# Data ownership

| Data | Owner | Where | Consumers |
|---|---|---|---|
| Video bookings, prison appointments (`VLB_COURT_PRE`, `VLB_COURT_MAIN`, `VLB_COURT_POST`, `VLB_PROBATION`), booking history, contacts, notifications | book-a-video-link-api | PostgreSQL, Flyway-managed | both UIs via REST; SAR service |
| Courts, probation teams, prisons (with `enabled` flag), reference codes | book-a-video-link-api | PostgreSQL; changed by Flyway migrations or `PUT /prison-admin/{prisonCode}` | both UIs |
| User preferred courts / probation teams (`UserCourt`, `UserProbation`) | book-a-video-link-api | PostgreSQL | booking UI |
| Local room decoration and schedules (`LocationAttribute`, `LocationSchedule`) | book-a-video-link-api | PostgreSQL; the rooms themselves live in Locations Inside Prison, referenced by DPS location UUID | booking UI (`/room-admin`) |
| Appointments (the prison-side copy) | Activities and Appointments API (external) | not in scope | written by the API from events; read by schedule UI |
| Sessions and system tokens | each UI | Redis (in-memory without Redis) | the UI itself |
| Daily-schedule filters | schedule UI | `req.session.journey.scheduleFilters` | itself |

Both UIs have no database ([book-a-video-link-ui › Architecture](../hmpps-book-a-video-link-ui/architecture.md), [video-conference-schedule-ui › Architecture](../hmpps-video-conference-schedule-ui/architecture.md)).

## Propagation

1. A booking is written to PostgreSQL by the API (`VideoBooking` aggregate with `PrisonAppointment` children).
2. After commit, `book-a-video-link.video-booking.created|amended|cancelled` is published to `domainevents`.
3. The API's own `bvls` queue handlers mirror this into Activities and Appointments ([flows](flows.md)); the schedule UI then reads both that and the API's `GET /schedule/prison/{prisonCode}`, which is backed by the SQL view `v_prison_schedule` (name from the [data model](../hmpps-book-a-video-link-api/data-model.md); the endpoint-to-view link is inferred).
4. Release, transfer and merge events from prisoner systems change or cancel bookings in the API.

Read-only schedule, event and appointment data in the API are SQL views (`R__v_*.sql`), so reporting and CSV extracts read the same tables. Whether other HMPPS services consume `book-a-video-link.*` events is not determined from these sources. The `migratedVideoBookingId` column indicates bookings migrated from an older system; which one is not stated.
