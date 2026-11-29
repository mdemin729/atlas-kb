---
title: Event processing (SQS listeners and notifiers)
summary: How the service consumes HMPPS domain events and external-system visit write events from SQS, routes them to notifier beans and forwards them to visit-scheduler.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/service/DomainEventListenerService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/service/VisitFromExternalSystemEventListenerService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/service/listeners/events/EventFeatureSwitch.kt
  - src/main/resources/application-dev.yml
  - helm_deploy/hmpps-manage-prison-visits-orchestration/values.yaml
---
# Event processing (SQS listeners and notifiers)

Two `@SqsListener` entry points use the container factory `hmppsQueueContainerFactoryProxy` from `hmpps-sqs-spring-boot-starter`.

## Listener 1: domain events (`prisonvisitsevents`)

`DomainEventListenerService.onDomainEvent` (`service/DomainEventListenerService.kt:32`):

1. Parses the SNS envelope (`SQSMessage`); only `Type == "Notification"` is handled.
2. Parses `Message` into `DomainEvent` (`eventType`, `additionalInformation`).
3. Checks `EventFeatureSwitch.isEnabled(eventType)`: global `hmpps.sqs.enabled` AND property `feature.event.<eventType>` (default true).
4. Resolves a Spring bean named exactly the event type and calls `process`.
5. Errors in a known event type are rethrown, so the message returns to the queue and eventually the DLQ. Parse failures of unknown messages are only logged (swallowed).

The queue is fed from the shared `domainevents` SNS topic (`arn` from secret `hmpps-domain-events-topic`). In dev the subscription filter only passes `incentives.iep-review.inserted/updated/deleted`; other environments' filters are set outside this repository (not determined).

### Handled event types (notifier beans)

| Event type | Notifier |
|---|---|
| `prison-offender-events.prisoner.released` | `PrisonerReleasedNotifier` (validated by `PrisonerReleasedInfoValidator`, then `VisitSchedulerService.processPrisonerReleased`) |
| `prison-offender-events.prisoner.received` | `PrisonerReceivedNotifier` |
| `prison-offender-events.prisoner.merged` | `PrisonerMergedNotifier` |
| `prison-offender-events.prisoner.restriction.changed` | `PrisonerRestrictionChangedNotifier` |
| `prison-offender-events.prisoner.contact-approved` / `contact-unapproved` | `VisitorApprovedNotifier` / `VisitorUnapprovedNotifier` |
| `non-associations.created` / `amended` / `closed` / `deleted` | `PrisonerNonAssociationNotifier` (four beans) |
| `person.alert.created` / `updated` / `deleted` / `inactive` | `PrisonerAlert*Notifier` |
| `prisoner-offender-search.prisoner.alerts-updated` | `PrisonerAlertsUpdatedNotifier` |
| `incentives.iep-review.inserted` / `updated` / `deleted` | `PrisonerIncentives*Notifier` |
| `contacts-api.prisoner-contact-restriction.created` / `updated` | `PrisonerContactRestriction*Notifier` |
| `contacts-api.contact-restriction.created` / `updated` | `ContactRestriction*Notifier` |
| `appointments.appointment-instance.created` / `updated` / `cancelled` / `deleted` | `CourtVideoAppointment*Notifier` |

Notifiers extend `EventNotifier`, which provides `getAdditionalInfo`, `isProcessableEvent` (validation, e.g. `SupportedPrisonValidator`) and `processEvent`. Most delegate to `VisitSchedulerService`, i.e. the visit-scheduler decides which visits to flag; this service is the translation layer.

## Listener 2: external-system visit writes (`prisonvisitswriteevents`)

`VisitFromExternalSystemEventListenerService.onEventReceived` parses `VisitFromExternalSystemEvent` and switches on `eventType`:

| eventType | Call to visit-scheduler |
|---|---|
| `VisitCreated` | `VisitSchedulerClient.createVisitFromExternalSystem` |
| `VisitUpdated` | `VisitSchedulerClient.updateVisitFromExternalSystem` |
| `VisitCancelled` | `VisitSchedulerClient.cancelVisitFromExternalSystem` |

Any other type, or any failure, throws so the message is retried/dead-lettered. This queue has no topic subscription in `application-dev.yml`; who publishes to it is not determined from the repository. A lookup route `GET /visits/external-system/{clientReference}` returns the visit reference for a client reference.

## Queues and operations

| Key | Queue name (dev/localstack) | DLQ |
|---|---|---|
| `prisonvisitsevents` | `sqs_hmpps_prison_visits_event_queue` | `sqs_hmpps_prison_visits_event_dlq` |
| `prisonvisitswriteevents` | `hmpps_prison_visits_write_events_queue` | `hmpps_prison_visits_write_events_dlq` |

In deployed environments the names come from Kubernetes secrets (see `values.yaml`). The queue-admin role is `ROLE_VISITS_QUEUE_ADMIN`; the ingress blocks `/queue-admin/retry-all-dlqs` externally. The README shows how to inject test events into localstack with `aws sqs send-message`.
