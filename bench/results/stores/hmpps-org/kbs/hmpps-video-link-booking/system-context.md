---
title: System context
summary: C4 level 1 view of HMPPS video link booking - the users, the three parts treated as one system, and the external HMPPS services and stores around it.
order: 10
sources:
  - hmpps-book-a-video-link-api/architecture.md
  - hmpps-book-a-video-link-ui/architecture.md
  - hmpps-video-conference-schedule-ui/architecture.md
  - hmpps-book-a-video-link-api/interfaces.md
---

# System context

The system lets courts, probation teams and prisons book and view video link hearings and meetings with people in prison, and lets prison staff see the daily schedule and room availability. It consists of three repositories (see [Containers](containers.md)): a booking UI, a booking API that owns the data, and a prison-side schedule UI.

## People

| Person | Uses | Evidence |
|---|---|---|
| Court users | `hmpps-book-a-video-link-ui` to book, amend, cancel and view court hearings (role `ROLE_VIDEO_LINK_COURT_USER`) | [book-a-video-link-ui › Architecture](../hmpps-book-a-video-link-ui/architecture.md) |
| Probation users (nDelius or external accounts) | The same UI for probation meetings (role `ROLE_BVLS_PROBATION`) | same |
| BVLS administrators | `/admin` pages of the booking UI: CSV extracts, prison/room/schedule configuration (`ROLE_BVLS_ADMIN`) | same |
| Prison staff | `hmpps-video-conference-schedule-ui` for the daily schedule, movement slips and room availability (`ROLE_PRISON`) | [video-conference-schedule-ui › Architecture](../hmpps-video-conference-schedule-ui/architecture.md) |

Prison users can also create bookings through the API; `BookingFacade` skips the availability check for a `PrisonUser` ([book-a-video-link-api › Architecture](../hmpps-book-a-video-link-api/architecture.md)). Which UI prison users use for that is not determined from these sources.

## Context diagram

```mermaid
flowchart LR
  court["Court users"]
  prob["Probation users"]
  admin["BVLS administrators"]
  prison["Prison staff"]
  subgraph sys["HMPPS video link booking"]
    bookUi["hmpps-book-a-video-link-ui"]
    api["hmpps-book-a-video-link-api"]
    schedUi["hmpps-video-conference-schedule-ui"]
  end
  auth["HMPPS Auth"]
  mua["Manage Users API"]
  pos["Prisoner (Offender) Search API"]
  aa["Activities and Appointments API"]
  lip["Locations Inside Prison API"]
  ov["Official Visits API"]
  notify["GOV.UK Notify"]
  events["HMPPS domain events (SNS/SQS)"]
  court --> bookUi
  prob --> bookUi
  admin --> bookUi
  prison --> schedUi
  bookUi --> api
  schedUi --> api
  sys --> auth
  sys --> mua
  sys --> pos
  sys --> aa
  sys --> lip
  sys --> ov
  api --> notify
  api <--> events
```

Diagram arrows from `sys` summarise per-part calls; which part calls which service is in [Integration](integration.md).

## What crosses the boundary

| Direction | What | Counterpart |
|---|---|---|
| In | Browser sessions of court, probation, admin and prison users | people above |
| Out / in | OAuth2 sign-in, client-credentials tokens, JWT validation | HMPPS Auth |
| Out | User and group lookups | Manage Users API |
| Out | Prisoner lookups by number/attributes | Prisoner (Offender) Search API |
| Out | Appointment creation/cancellation/search for bookings; appointment data for the schedule | Activities and Appointments API |
| Out | Room (location) data | Locations Inside Prison API |
| Out | Video official visits for the schedule | Official Visits API |
| Out | Emails to courts, probation and administrators | GOV.UK Notify |
| Out | Domain events `book-a-video-link.*` | SNS topic `domainevents` |
| In | `prisoner-offender-search.prisoner.released` / `received`, `prison-offender-events.prisoner.merged` / `video-appointment.cancelled` / `appointments-changed` | HMPPS domain events |
| Out | Page-view audit events | HMPPS audit SQS queue |
| Out | Session and token cache | Redis (both UIs) |
| In | Subject access request calls; `ROLE_PRISONER_SCHEDULES__RO` callers of `/integrations/schedules/*` | other HMPPS services (callers not determined) |

External services are not documented in the sources used here; only the calls made to them are. See [Integration](integration.md) and [Cross-cutting](cross-cutting.md).
