---
title: Integration
summary: Contracts between the parts - the API endpoints each UI consumes, domain events published and consumed, shared libraries and stores - ending with all unmatched interfaces.
order: 30
sources:
  - hmpps-book-a-video-link-api/interfaces.md
  - hmpps-book-a-video-link-ui/interfaces.md
  - hmpps-video-conference-schedule-ui/interfaces.md
---

# Integration

## HTTP: Book A Video Link API

Provider: `hmpps-book-a-video-link-api` ([interfaces](../hmpps-book-a-video-link-api/interfaces.md)). All endpoints need an HMPPS Auth JWT and a role (`BOOK_A_VIDEO_LINK_ADMIN`, `BVLS_ACCESS__RW`, `BVLS_ACCESS__RO`, `BVLS_ACCESS__R`). Both UIs call it with a client-credentials system token that carries the signed-in username, rather than forwarding the user token ([book-a-video-link-ui › Architecture](../hmpps-book-a-video-link-ui/architecture.md), [video-conference-schedule-ui › Architecture](../hmpps-video-conference-schedule-ui/architecture.md)).

| Endpoint group | Endpoints | Consumer | Confidence |
|---|---|---|---|
| Bookings | `POST /video-link-booking`, `GET/PUT/DELETE /video-link-booking/id/{videoBookingId}`, `POST /video-link-booking/request` | book-a-video-link-ui | confirmed |
| Availability | `POST /availability`, `/availability/by-time-slot`, `/availability/by-date-and-time` | book-a-video-link-ui | confirmed |
| Courts and probation teams | `GET /courts`, `GET /probation-teams` | both UIs | confirmed |
| User preferences | `GET/POST /courts/user-preferences[/set]`, `GET/POST /probation-teams/user-preferences[/set]`, `PUT /probation-teams/user-preferences/delius-migrate` | book-a-video-link-ui | confirmed |
| Prisons | `GET /prisons/list`, `GET /prisons/{prisonCode}/locations` (booking UI); `GET /prisons/{prisonCode}` (both UIs); `PUT /prison-admin/{prisonCode}` | as listed | confirmed |
| Room admin | `GET/POST/PUT/DELETE /room-admin/{dpsLocationId}`, `POST .../schedule`, `PUT/DELETE .../schedule/{scheduleId}` | book-a-video-link-ui | confirmed |
| Schedules | `POST /schedule/courts[/paginated]`, `POST /schedule/probation-teams[/paginated]` | book-a-video-link-ui | confirmed |
| Prison schedule | `GET /schedule/prison/{prisonCode}` | video-conference-schedule-ui | confirmed |
| Video events | `POST /video-events/prison/{prisonCode}/list-by-location` | video-conference-schedule-ui | confirmed |
| Reference data | `GET /reference-codes/group/{groupCode}` | book-a-video-link-ui | confirmed |
| CSV extracts | `GET /download-csv/court-data-by-hearing-date`, `court-data-by-booking-date`, `probation-data-by-meeting-date`, `probation-data-by-booking-date`, `prison-room-configuration-data` | book-a-video-link-ui | confirmed |
| Single-agency schedule | UI `GET /schedule/{agencyType}/{agencyCode}` vs API `GET /schedule/court/{courtCode}`, `/schedule/probation/{probationTeamCode}` | book-a-video-link-ui | inferred (templated path) |

The booking UI's own interface list states that the API paths in its frontmatter are the full set used by its client.

## Events

| Event / topic | Provider | Consumers | Notes |
|---|---|---|---|
| `book-a-video-link.video-booking.created` / `.amended` / `.cancelled` (`{videoBookingId}`), `book-a-video-link.appointment.created` (`{appointmentId}`) | book-a-video-link-api via `OutboundEventsPublisher` to SNS topic `domainevents` | the API itself via SQS queue `bvls` (DLQ attached); no other consumer in this system | The `bvls` handlers create or cancel appointments in Activities and Appointments. Other HMPPS consumers are not determined. |
| `prisoner-offender-search.prisoner.released`, `.received` | external (prisoner search) | book-a-video-link-api | release/transfer cancels future bookings |
| `prison-offender-events.prisoner.merged`, `.video-appointment.cancelled`, `.appointments-changed` | external | book-a-video-link-api | |

Details: [book-a-video-link-api › Interfaces](../hmpps-book-a-video-link-api/interfaces.md). The UIs publish and consume no domain events.

## Shared stores and libraries

| Item | Used by | Notes |
|---|---|---|
| PostgreSQL database | book-a-video-link-api only | Not shared; see [Data](data.md) |
| Redis (`elasticache-redis` secret) | both UIs, each with its own instance/secret | Session and system-token cache. Whether the two share an instance is not determined. |
| HMPPS audit SQS queue | both UIs | `@ministryofjustice/hmpps-audit-client`, `AUDIT_SQS_QUEUE_URL` |
| `@ministryofjustice/hmpps-audit-client`, `hmpps-monitoring`, `frontend`, `govuk-frontend`, `express` | both UIs | npm libraries |
| `@ministryofjustice/hmpps-auth-clients`, `hmpps-rest-client`, `hmpps-connect-dps-components` | schedule UI | The booking UI instead has its own `RestClient` and `passport-oauth2` |
| `hmpps-kotlin-spring-boot-starter`, `hmpps-sqs-spring-boot-starter` | api | |

## Unmatched interfaces

Consumed, no provider in this system (external services, or names not matching):

- API: `hmpps-auth`, `activities-appointments`, `locations-inside-prison`, `manage-users`, `prisoner-search`, `official-visits-api`, GOV.UK Notify; topics `prisoner-offender-search.prisoner.released`/`received`, `prison-offender-events.prisoner.merged`/`video-appointment.cancelled`/`appointments-changed`.
- Booking UI: HMPPS Auth (`POST /oauth/token`), Manage Users API (`GET /users/me`, `GET /externalusers/{userId}/groups`), Prisoner Offender Search API (`GET /prisoner/{prisonerNumber}`, `POST /prisoner-search/prisoner-numbers`, `POST /attribute-search`), Token Verification API, Redis, audit queue. Its listed `GET /probation-teams` is matched by the API; the list also shows it in the unmatched set, a duplicate by name only.
- Schedule UI: Activities And Appointments API (`POST /appointments/{prisonId}/search`, `GET /appointment-categories`), Locations Inside Prison API, Prison Register API (`GET /prisons/id/{prisonId}`), Prison API, Official Visits API, Frontend Components API, Manage Users API (`GET /users/{username}`), Prisoner Search API, Token Verification API, audit queue `sqs-hmpps-audit-secret`, Redis.

Note: the schedule UI's [flow page](../hmpps-video-conference-schedule-ui/flows.md) draws `GET /prisons/id` to the Book A Video Link API, whereas its [interfaces page](../hmpps-video-conference-schedule-ui/interfaces.md) attributes `GET /prisons/id/{prisonId}` to Prison Register API. The interfaces page is treated as authoritative; the API also provides `GET /prisons/{prisonCode}` which the schedule UI does consume.

Provided, no consumer in this system:

- API: `GET /integrations/schedules/court-bookings/ids` and `/probation-bookings/ids` (role `ROLE_PRISONER_SCHEDULES__RO`, meant for other services), `GET /schedule/court/{courtCode}`, `GET /schedule/probation/{probationTeamCode}` (possibly the targets of the booking UI's templated path), `POST /video-link-booking/search`, `POST /job-admin/run/{jobName}` (CronJobs, blocked at ingress), `POST /utility/publish`, all four `book-a-video-link.*` events outside the API itself.
- Booking UI: `/health`, `/ping`, `/info`. Schedule UI: its pages, `/health`, `/ping`, `/info` (browser-facing).
