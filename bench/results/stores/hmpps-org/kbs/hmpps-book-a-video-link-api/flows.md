---
title: Runtime flows
summary: Sequence diagrams for creating a booking, handling a prisoner release event, and running scheduled CronJob-triggered jobs.
order: 60
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/facade/BookingFacade.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/service/events
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/service/jobs
  - helm_deploy/hmpps-book-a-video-link-api/values.yaml
---

# Runtime flows

## Create a booking

```mermaid
sequenceDiagram
  participant ui as BVLS front end
  participant ctl as VideoLinkBookingController
  participant fac as BookingFacade
  participant db as PostgreSQL
  participant sns as SNS domainevents
  participant sqs as SQS bvls
  participant aa as Activities and Appointments API
  participant nt as GOV.UK Notify
  ui->>ctl: POST /video-link-booking
  ctl->>fac: create(request, user)
  fac->>fac: availability check unless PrisonUser
  fac->>db: save booking and appointments (own transaction)
  fac->>sns: video-booking.created
  fac->>nt: emails to court or probation, prison
  sns->>sqs: fan out
  sqs->>aa: handler creates appointment series
```

The facade commits the booking first, then publishes the event, sends emails and records telemetry. Event publishing errors are logged only. The listener side (`VideoBookingCreatedEventHandler`) syncs to Activities & Appointments; a failure there is retried via SQS.

## Prisoner released or transferred

```mermaid
sequenceDiagram
  participant src as Prisoner events source
  participant sqs as SQS bvls
  participant lst as InboundEventsListener
  participant h as PrisonerReleasedEventHandler
  participant fac as BookingFacade
  src->>sqs: prisoner-offender-search.prisoner.released
  sqs->>lst: message
  lst->>h: handle(event)
  h->>h: ignore temporary release
  h->>fac: prisonerReleased or prisonerTransferred per future booking
  fac->>fac: cancel booking, publish video-booking.cancelled, send emails
```

## Scheduled jobs

A Kubernetes CronJob posts to `/job-admin/run/{jobName}`; `JobTriggerService` dispatches on `JobType`.

| Job type | Cron (`values.yaml`, Europe/London) | Purpose |
|---|---|---|
| `COURT_HEARING_LINK_REMINDER` | `0 15 * * *` | Remind courts to supply a hearing link (bookings with no `videoUrl`) |
| `PROBATION_OFFICER_DETAILS_REMINDER` | `0 12 * * *` | Remind probation teams to add officer details |
| `PROBATION_OFFICER_ATTENDANCE_REMINDER` | `0 15 * * 1-5` | Attendance reminder email |
| `NEW_PRISON_VIDEO_ROOM` | `0 9 * * 1-5` | Notify administrators (`ADMINISTRATION_EMAILS`) of new video rooms |
| `REACTIVATE_BLOCKED_LOCATIONS` | `0,15,30,45 6-21 * * *` | Reactivate blocked rooms |

Purposes beyond the job names and email template names were not traced in each job class.
