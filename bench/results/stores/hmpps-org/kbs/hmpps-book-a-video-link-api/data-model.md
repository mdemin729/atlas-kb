---
title: Data model
summary: PostgreSQL entities for video bookings, prison appointments, courts, probation teams, rooms and notifications, plus Flyway migration layout.
order: 50
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/entity
  - src/main/resources/migrations
  - src/main/resources/application.yml
---

# Data model

PostgreSQL, accessed via Spring Data JPA (`open-in-view: false`, `ddl-auto: none`). The schema is created only by Flyway (`spring.flyway.locations`: `classpath:/migrations/common` plus `prod`; the `dev` and `local` profiles use `common` plus `dev`).

## Entities (package `entity/`)

| Entity | Notes |
|---|---|
| `VideoBooking` (`video_booking`) | Aggregate root. `bookingType` COURT or PROBATION, `court` or `probationTeam`, `hearingType` / `probationMeetingType`, `statusCode` (default ACTIVE), notes for staff/prisoners, `videoUrl`, `hmctsNumber`, `guestPin`, created/amended audit, `migratedVideoBookingId` for bookings migrated from the older system. Source assumes one prisoner per booking (TODO for co-defendants). |
| `PrisonAppointment` | Child of booking: prison, prisoner number, appointment type (`VLB_COURT_PRE`, `VLB_COURT_MAIN`, `VLB_COURT_POST`, `VLB_PROBATION`), date, start/end time, DPS location UUID. |
| `Court`, `ProbationTeam`, `Prison` | Reference entities with an `enabled` flag; enabling a court, team or prison is done by migration or admin endpoint. |
| `UserCourt`, `UserProbation` | A user's preferred courts / teams. |
| `LocationAttribute`, `LocationSchedule` | Local decoration of rooms that live in Locations Inside Prison: status, usage and permitted schedule. |
| `AdditionalBookingDetail` | Extra contact/probation officer details for a booking. |
| `BookingContact`, `Contact` | Contacts attached to bookings and prison contact details. |
| `BookingHistory`, `BookingHistoryAppointment` | Snapshot history of changes; also the source for subject access requests (`SubjectAccessRequestRepository`). |
| `Notification` | Record of emails sent. |
| `ReferenceCode` | Grouped reference data (hearing types, probation meeting types, ...) served by `GET /reference-codes/group/{groupCode}`. |
| `VideoBookingEvent`, `VideoAppointment`, `ScheduleItem` | Read-only mappings over SQL views (`R__v_*.sql`), used for schedules, events and reports. |

```mermaid
erDiagram
  VIDEO_BOOKING ||--o{ PRISON_APPOINTMENT : has
  VIDEO_BOOKING }o--o| COURT : for
  VIDEO_BOOKING }o--o| PROBATION_TEAM : for
  VIDEO_BOOKING ||--o{ BOOKING_HISTORY : history
  BOOKING_HISTORY ||--o{ BOOKING_HISTORY_APPOINTMENT : has
  VIDEO_BOOKING ||--o{ BOOKING_CONTACT : has
  VIDEO_BOOKING ||--o| ADDITIONAL_BOOKING_DETAIL : has
  VIDEO_BOOKING ||--o{ NOTIFICATION : sent
  PRISON_APPOINTMENT }o--|| PRISON : at
  LOCATION_ATTRIBUTE ||--o{ LOCATION_SCHEDULE : has
  PRISON ||--o{ LOCATION_ATTRIBUTE : rooms
  COURT ||--o{ USER_COURT : preferred
  PROBATION_TEAM ||--o{ USER_PROBATION : preferred
```

The relationships are inferred from entity annotations and names; exact column definitions are in `src/main/resources/migrations/common/V2024.10.08__baseline_tables.sql` and later migrations.

## Migrations

- `migrations/common`: versioned `V<yyyy.MM.dd>[.n]__description.sql` (baseline Oct 2024 onward) covering schema changes and reference data (new courts, probation teams, enabling prisons).
- Repeatable `R__v_*.sql`: views `v_all_contacts`, `v_booking_contacts`, `v_prison_schedule`, `v_video_appointments`, `v_video_booking_event`.
- `migrations/dev`: dev-only seed data. `migrations/prod`: prod-only fixes.
- Test cleanup SQL lives in `src/test/resources/integration-test-data/`.
