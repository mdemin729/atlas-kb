---
title: Flows
summary: End-to-end scenarios across the parts - a court booking from UI through API to Activities and Appointments, the prison daily schedule, release-driven cancellation and scheduled jobs.
order: 40
sources:
  - hmpps-book-a-video-link-ui/flows.md
  - hmpps-book-a-video-link-api/flows.md
  - hmpps-video-conference-schedule-ui/flows.md
  - hmpps-book-a-video-link-api/architecture.md
---

# Flows

## Court books a video link

```mermaid
sequenceDiagram
  participant u as Court user
  participant ui as book-a-video-link-ui
  participant pos as Prisoner Offender Search API
  participant api as book-a-video-link-api
  participant db as PostgreSQL
  participant sns as SNS domainevents
  participant q as SQS bvls
  participant aa as Activities and Appointments API
  participant n as GOV.UK Notify
  u->>ui: search for prisoner
  ui->>pos: POST /attribute-search
  u->>ui: choose date and times
  ui->>api: POST /availability
  api-->>ui: free rooms or alternatives
  u->>ui: confirm
  ui->>api: POST /video-link-booking
  api->>db: save booking and appointments
  api->>sns: book-a-video-link.video-booking.created
  api->>n: emails
  api-->>ui: booking id
  sns->>q: fan out
  q->>api: handler
  api->>aa: create appointment series
```

Walkthrough: the UI keeps per-tab journey state in the session and calls the API with a system token for the signed-in user ([book-a-video-link-ui › Flows](../hmpps-book-a-video-link-ui/flows.md)). The API's `BookingFacade` commits first, then publishes, emails and records telemetry; the event is consumed from the API's own queue `bvls` to sync Activities and Appointments, retried via SQS and dead-lettered on repeated failure ([book-a-video-link-api › Flows](../hmpps-book-a-video-link-api/flows.md)). The prison-side effect is therefore asynchronous. Amend and cancel use `PUT`/`DELETE /video-link-booking/id/{videoBookingId}` and emit `.amended` / `.cancelled` (the amend and cancel event handlers are not traced in the pages read).

## Prison staff view the daily schedule

```mermaid
sequenceDiagram
  participant s as Prison staff
  participant ui as video-conference-schedule-ui
  participant api as book-a-video-link-api
  participant aa as Activities and Appointments API
  participant ps as Prisoner Search API
  participant mu as Manage Users API
  s->>ui: GET / with date
  par schedule sources
    ui->>aa: POST /appointments/{prisonId}/search
    ui->>api: GET /schedule/prison/{prisonCode}
  end
  ui->>ps: POST /prisoner-search/prisoner-numbers
  ui->>mu: GET /users/{username}
  ui-->>s: daily schedule page
```

The UI merges appointments from Activities and Appointments with bookings from the API (and, behind a feature toggle, official visits from Official Visits API). The prison is the user's active caseload; the UI also loads the prison record via the API (`GET /prisons/{prisonCode}`) ([video-conference-schedule-ui › Flows](../hmpps-video-conference-schedule-ui/flows.md)). Room availability (`/room-availability`) uses `POST /video-events/prison/{prisonCode}/list-by-location`; the exact calls per view are in the schedule UI KB, not read here.

## Prisoner released or transferred

A `prisoner-offender-search.prisoner.released` message arrives on `bvls`; `PrisonerReleasedEventHandler` ignores temporary releases, and otherwise cancels each future booking through `BookingFacade`, publishing `book-a-video-link.video-booking.cancelled` and sending emails. No UI participates. See [book-a-video-link-api › Flows](../hmpps-book-a-video-link-api/flows.md).

## Scheduled jobs

Five Kubernetes CronJobs POST to the API's `/job-admin/run/<JOB_TYPE>` (reminders to courts and probation teams, new-room notification to administrators, reactivation of blocked rooms). Schedules and job types: [book-a-video-link-api › Flows](../hmpps-book-a-video-link-api/flows.md#scheduled-jobs). Endpoint is blocked at ingress from outside the cluster.

## Sign-in (both UIs)

Browser to UI, redirect to HMPPS Auth, callback, then role checks. The booking UI resolves court / probation / admin type via Manage Users API (`GET /users/me`, `GET /externalusers/{userId}/groups`); the schedule UI requires `ROLE_PRISON`. See [Cross-cutting](cross-cutting.md).
