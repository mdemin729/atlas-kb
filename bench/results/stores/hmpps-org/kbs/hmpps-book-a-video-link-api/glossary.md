---
title: Glossary
summary: Domain and project-specific terms used in the Book a Video Link API.
order: 80
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/entity
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/service/events/DomainEvents.kt
---

# Glossary

| Term | Meaning |
|---|---|
| BVLS | Book a Video Link Service (this API and its front end). |
| Video booking | `VideoBooking`: a court hearing or probation meeting held over video with a prisoner. |
| Court booking / probation booking | `BookingType.COURT` / `PROBATION`. Court bookings have pre, main and post appointments (`VLB_COURT_PRE/MAIN/POST`); probation have `VLB_PROBATION`. |
| Prison appointment | `PrisonAppointment`: the prison-side time slot in a specific room for a prisoner. |
| DPS location id | UUID of a room in Locations Inside Prison (`dpsLocationId`). |
| Decorated room | A room augmented with local attributes and schedules (`room-admin` endpoints). |
| Prisoner number / NOMS number | Prisoner identifier (`nomsNumber` in events). |
| Prison user / Delius user / external user / service user | User kinds handled by `BookingFacade` (prison staff, probation officers via Delius, external court users, the system). |
| Domain event | Message on the HMPPS SNS `domainevents` topic. |
| DLQ | Dead-letter queue for the `bvls` queue. |
| SAR | Subject Access Request; supported via `SubjectAccessRequestService` and a mustache template. |
| Activities & Appointments | HMPPS service where mirrored appointments are created so prison staff see them. |
| Request booking | Court or probation asks the prison to arrange a booking (`POST /video-link-booking/request`). |
