---
title: Domain events (inbound and outbound)
summary: How the API publishes booking domain events to SNS and consumes prisoner and booking events from its SQS queue, including handler behaviour and external appointment sync.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/service/events/DomainEvents.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/service/events/InboundEventsListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/service/events/OutboundEventsPublisher.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/service/events/ManageExternalAppointmentsService.kt
  - src/main/resources/application-localstack.yml
---

# Domain events (inbound and outbound)

Package: `src/main/kotlin/.../service/events/`.

## Event catalogue

`DomainEventType` in `service/events/DomainEvents.kt` is the single enum of known events; each entry knows how to deserialise its payload.

| Event type | Direction | Handler / effect |
|---|---|---|
| `book-a-video-link.video-booking.created` | published and consumed | `VideoBookingCreatedEventHandler` |
| `book-a-video-link.video-booking.amended` | published and consumed | `VideoBookingAmendedEventHandler` |
| `book-a-video-link.video-booking.cancelled` | published and consumed | `VideoBookingCancelledEventHandler` |
| `book-a-video-link.appointment.created` | published and consumed | `AppointmentCreatedEventHandler` |
| `prisoner-offender-search.prisoner.released` | consumed | `PrisonerReleasedEventHandler` |
| `prisoner-offender-search.prisoner.received` | consumed | `PrisonerReceivedEventHandler` |
| `prison-offender-events.prisoner.merged` | consumed | `PrisonerMergedEventHandler` |
| `prison-offender-events.prisoner.video-appointment.cancelled` | consumed | `PrisonerVideoAppointmentCancelledEventHandler` |
| `prison-offender-events.prisoner.appointments-changed` | consumed | `PrisonerAppointmentsChangedEventHandler` |

Note that `application-localstack.yml` filters the `bvls` queue subscription on a subset (it omits `prisoner.received` and `appointments-changed`); the deployed queue filter is defined outside this repository (not determined from the repository).

## Outbound

`OutboundEventsPublisher` looks up the SNS topic with id `domainevents` through `HmppsQueueService` and publishes the JSON-serialised event with an `eventType` message attribute. Failures are logged and swallowed (`runCatching ... onFailure { log.error }`), so a failed publish does not fail the booking. `OutboundEventsService` is the entry point used by `BookingFacade`; `UtilityController` (`POST /utility/publish`) can republish events manually.

## Inbound

`InboundEventsListener` (`@SqsListener("bvls", factory = "hmppsQueueContainerFactoryProxy")`, active unless profile `test` or `local`) unwraps the SNS envelope, accepts only `Type == "Notification"`, maps `MessageAttributes.eventType` to a `DomainEventType` and passes the event to `InboundEventsService.process`. Unknown event types are logged and dropped. Exceptions are rethrown so the message is retried and then moves to the DLQ (`HMPPS_SQS_QUEUES_BVLS_DLQ_NAME`; visibility timeouts `1, 10, 60, 600` in `application.yml`).

### Handler behaviour worth knowing

- **Release**: `PrisonerReleasedEventHandler` ignores temporary reasons (`TEMPORARY_ABSENCE_RELEASE`, `SENT_TO_COURT`). For `TRANSFERRED` it calls `BookingFacade.prisonerTransferred`, for `RELEASED` / `RELEASED_TO_HOSPITAL` it calls `prisonerReleased`; both cancel the booking and send emails. Only bookings whose appointments are all still in the future are affected.
- **Booking events**: these mirror BVLS bookings into Activities & Appointments via `ManageExternalAppointmentsService` (`createAppointment`, `cancelCurrentAppointment`, `cancelPreviousAppointment`, `amendAppointment`). Create first looks for an existing matching appointment because network timeouts were seen even when the external call had succeeded (comment in source), making retries idempotent.
- Errors in the external sync must be rethrown to trigger retry (class KDoc).

## Related

[Flows](../flows.md), [Interfaces](../interfaces.md), [Architecture](../architecture.md).
