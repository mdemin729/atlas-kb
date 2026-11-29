---
title: HMPPS video link booking
summary: A booking API with two web UIs through which courts, probation teams and prisons book video link hearings and prison staff view the daily schedule and room availability.
order: 0
sources:
  - hmpps-book-a-video-link-api/index.md
  - hmpps-book-a-video-link-ui/index.md
  - hmpps-video-conference-schedule-ui/index.md
---

# HMPPS video link booking

Courts and probation teams book video link hearings and meetings with prisoners through `hmpps-book-a-video-link-ui`; both that UI and prison staff's `hmpps-video-conference-schedule-ui` rely on `hmpps-book-a-video-link-api`, which owns the bookings and room configuration, emits `book-a-video-link.*` events and syncs appointments to Activities and Appointments. This wiki follows the C4 model: context and container pages here, component detail in the linked source knowledge bases.

```mermaid
flowchart LR
  cu["Court, probation, admin users"] --> bookUi["hmpps-book-a-video-link-ui"]
  ps["Prison staff"] --> schedUi["hmpps-video-conference-schedule-ui"]
  bookUi --> api["hmpps-book-a-video-link-api"]
  schedUi --> api
  api --> db[("PostgreSQL")]
  api -->|"domainevents"| ev["SNS/SQS"]
  api --> ext["Activities and Appointments, Notify, Locations, Prisoner Search"]
```

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| `hmpps-book-a-video-link-ui` | Court/probation/admin web UI for booking and managing video links | [index](../hmpps-book-a-video-link-ui/index.md) |
| `hmpps-book-a-video-link-api` | Kotlin/Spring Boot API owning bookings, availability, rooms, events, emails | [index](../hmpps-book-a-video-link-api/index.md) |
| `hmpps-video-conference-schedule-ui` | Prison staff view of the daily schedule and room availability | [index](../hmpps-video-conference-schedule-ui/index.md) |

## Pages

| Page | Summary |
|---|---|
| [System context](system-context.md) | Users, the system as one box and the external HMPPS services around it. |
| [Containers](containers.md) | The three parts and a relationship table with confidence. |
| [Integration](integration.md) | API endpoints, events, shared stores and libraries, and unmatched interfaces. |
| [Flows](flows.md) | Booking, daily schedule, release cancellation, scheduled jobs, sign-in. |
| [Data ownership](data.md) | Who owns which data and how bookings propagate. |
| [Cross-cutting](cross-cutting.md) | Auth, tokens, sessions, audit, telemetry, toggles and deployment. |
