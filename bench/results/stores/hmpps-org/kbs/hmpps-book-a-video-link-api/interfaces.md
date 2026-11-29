---
title: Interfaces
summary: Everything crossing the repository boundary - REST endpoints, domain events published and consumed, downstream APIs, PostgreSQL, GOV.UK Notify, and required configuration and secrets.
order: 20
provides:
  - kind: http-endpoint
    name: "POST /video-link-booking"
    note: Create a court or probation video booking
  - kind: http-endpoint
    name: "PUT /video-link-booking/id/{videoBookingId}"
  - kind: http-endpoint
    name: "GET /video-link-booking/id/{videoBookingId}"
  - kind: http-endpoint
    name: "DELETE /video-link-booking/id/{videoBookingId}"
  - kind: http-endpoint
    name: "POST /video-link-booking/request"
  - kind: http-endpoint
    name: "POST /video-link-booking/search"
  - kind: http-endpoint
    name: "POST /availability"
  - kind: http-endpoint
    name: "POST /availability/by-time-slot"
  - kind: http-endpoint
    name: "POST /availability/by-date-and-time"
  - kind: http-endpoint
    name: "GET /courts"
  - kind: http-endpoint
    name: "GET /courts/user-preferences"
  - kind: http-endpoint
    name: "POST /courts/user-preferences/set"
  - kind: http-endpoint
    name: "GET /probation-teams"
  - kind: http-endpoint
    name: "GET /probation-teams/user-preferences"
  - kind: http-endpoint
    name: "POST /probation-teams/user-preferences/set"
  - kind: http-endpoint
    name: "PUT /probation-teams/user-preferences/delius-migrate"
  - kind: http-endpoint
    name: "GET /prisons/list"
  - kind: http-endpoint
    name: "GET /prisons/{prisonCode}"
  - kind: http-endpoint
    name: "GET /prisons/{prisonCode}/locations"
  - kind: http-endpoint
    name: "PUT /prison-admin/{prisonCode}"
  - kind: http-endpoint
    name: "GET /room-admin/{dpsLocationId}"
  - kind: http-endpoint
    name: "POST /room-admin/{dpsLocationId}"
  - kind: http-endpoint
    name: "PUT /room-admin/{dpsLocationId}"
  - kind: http-endpoint
    name: "DELETE /room-admin/{dpsLocationId}"
  - kind: http-endpoint
    name: "POST /room-admin/{dpsLocationId}/schedule"
  - kind: http-endpoint
    name: "PUT /room-admin/{dpsLocationId}/schedule/{scheduleId}"
  - kind: http-endpoint
    name: "DELETE /room-admin/{dpsLocationId}/schedule/{scheduleId}"
  - kind: http-endpoint
    name: "GET /schedule/prison/{prisonCode}"
  - kind: http-endpoint
    name: "GET /schedule/court/{courtCode}"
  - kind: http-endpoint
    name: "GET /schedule/probation/{probationTeamCode}"
  - kind: http-endpoint
    name: "POST /schedule/courts"
  - kind: http-endpoint
    name: "POST /schedule/probation-teams"
  - kind: http-endpoint
    name: "POST /schedule/courts/paginated"
  - kind: http-endpoint
    name: "POST /schedule/probation-teams/paginated"
  - kind: http-endpoint
    name: "GET /reference-codes/group/{groupCode}"
  - kind: http-endpoint
    name: "POST /video-events/prison/{prisonCode}/list-by-location"
  - kind: http-endpoint
    name: "GET /integrations/schedules/court-bookings/ids"
    note: Role ROLE_PRISONER_SCHEDULES__RO
  - kind: http-endpoint
    name: "GET /integrations/schedules/probation-bookings/ids"
    note: Role ROLE_PRISONER_SCHEDULES__RO
  - kind: http-endpoint
    name: "GET /download-csv/court-data-by-hearing-date"
  - kind: http-endpoint
    name: "GET /download-csv/probation-data-by-meeting-date"
  - kind: http-endpoint
    name: "GET /download-csv/court-data-by-booking-date"
  - kind: http-endpoint
    name: "GET /download-csv/probation-data-by-booking-date"
  - kind: http-endpoint
    name: "GET /download-csv/prison-room-configuration-data"
  - kind: topic
    name: "domainevents"
    note: SNS topic id; carries book-a-video-link.* events
  - kind: topic
    name: "book-a-video-link.video-booking.created"
  - kind: topic
    name: "book-a-video-link.video-booking.amended"
  - kind: topic
    name: "book-a-video-link.video-booking.cancelled"
  - kind: topic
    name: "book-a-video-link.appointment.created"
  - kind: datastore
    name: "hmpps-book-a-video-link-api PostgreSQL database"
    note: Owned schema, Flyway-managed
consumes:
  - kind: topic
    name: "prisoner-offender-search.prisoner.released"
  - kind: topic
    name: "prisoner-offender-search.prisoner.received"
  - kind: topic
    name: "prison-offender-events.prisoner.merged"
  - kind: topic
    name: "prison-offender-events.prisoner.video-appointment.cancelled"
  - kind: topic
    name: "prison-offender-events.prisoner.appointments-changed"
  - kind: topic
    name: "domainevents"
  - kind: service
    name: "hmpps-auth"
    note: JWKS validation and client_credentials token endpoint
  - kind: service
    name: "activities-appointments"
    note: Activities & Appointments API
  - kind: service
    name: "locations-inside-prison"
  - kind: service
    name: "manage-users"
  - kind: service
    name: "prisoner-search"
  - kind: service
    name: "official-visits-api"
  - kind: service
    name: "GOV.UK Notify"
  - kind: datastore
    name: "hmpps-book-a-video-link-api PostgreSQL database"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
  - kind: package
    name: "uk.gov.service.notify:notifications-java-client"
  - kind: package
    name: "com.googlecode.libphonenumber:libphonenumber"
---

# Interfaces

Everything here is derived from the controllers in `src/main/kotlin/.../resource/`, the event classes in `service/events/`, the WebClient configuration and the Helm values. See [architecture](architecture.md) for how the pieces fit together.

## Provides

### HTTP endpoints

All endpoints require a JWT from HMPPS Auth and a role check via `@PreAuthorize`. Roles: `ADMIN` = `BOOK_A_VIDEO_LINK_ADMIN`, `RW` = `BVLS_ACCESS__RW`, `RO` = `BVLS_ACCESS__RO`, `R` = `BVLS_ACCESS__R`.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /video-link-booking` | Create booking. ADMIN, RW | `resource/VideoLinkBookingController.kt` |
| http-endpoint | `PUT /video-link-booking/id/{videoBookingId}` | Amend booking. ADMIN, RW | `resource/VideoLinkBookingController.kt` |
| http-endpoint | `GET /video-link-booking/id/{videoBookingId}` | Fetch booking. ADMIN, RW, RO | `resource/VideoLinkBookingController.kt` |
| http-endpoint | `DELETE /video-link-booking/id/{videoBookingId}` | Cancel booking. ADMIN, RW | `resource/VideoLinkBookingController.kt` |
| http-endpoint | `POST /video-link-booking/request` | Request (not confirm) a booking. ADMIN | `resource/VideoLinkBookingController.kt` |
| http-endpoint | `POST /video-link-booking/search` | Search bookings. ADMIN, RW | `resource/VideoLinkBookingController.kt` |
| http-endpoint | `POST /availability`, `/availability/by-time-slot`, `/availability/by-date-and-time` | Room availability and alternatives. ADMIN, RW | `resource/AvailabilityController.kt` |
| http-endpoint | `GET /courts`, `GET /courts/user-preferences`, `POST /courts/user-preferences/set` | Courts and a user's preferred courts. Preferences: ADMIN | `resource/CourtsController.kt` |
| http-endpoint | `GET /probation-teams`, `GET /probation-teams/user-preferences`, `POST /probation-teams/user-preferences/set`, `PUT /probation-teams/user-preferences/delius-migrate` | Probation teams and preferences. Preferences: ADMIN | `resource/ProbationTeamsController.kt` |
| http-endpoint | `GET /prisons/list`, `GET /prisons/{prisonCode}`, `GET /prisons/{prisonCode}/locations` | Prisons and their video rooms | `resource/PrisonsController.kt` |
| http-endpoint | `PUT /prison-admin/{prisonCode}` | Amend prison settings. ADMIN | `resource/PrisonAdministrationController.kt` |
| http-endpoint | `/room-admin/{dpsLocationId}` GET/POST/PUT/DELETE and `/schedule[/{scheduleId}]` POST/PUT/DELETE | Decorated room and room schedule admin. ADMIN | `resource/RoomAdministrationController.kt` |
| http-endpoint | `GET /schedule/prison/{prisonCode}`, `/schedule/court/{courtCode}`, `/schedule/probation/{probationTeamCode}`; `POST /schedule/courts`, `/schedule/probation-teams` and `.../paginated` | Booking schedules. ADMIN, RW | `resource/ScheduleController.kt` |
| http-endpoint | `GET /reference-codes/group/{groupCode}` | Reference data. ADMIN, RW | `resource/ReferenceCodeController.kt` |
| http-endpoint | `POST /video-events/prison/{prisonCode}/list-by-location` | Video events per location. ADMIN, RW, R | `resource/VideoEventsByLocationController.kt` |
| http-endpoint | `GET /integrations/schedules/court-bookings/ids`, `/probation-bookings/ids` | Role `ROLE_PRISONER_SCHEDULES__RO`, for other services | `resource/PrisonerSchedulesIntegrationsController.kt` |
| http-endpoint | `GET /download-csv/{court-data-by-hearing-date, probation-data-by-meeting-date, court-data-by-booking-date, probation-data-by-booking-date, prison-room-configuration-data}` | CSV extracts. ADMIN | `resource/CsvDataExtractionController.kt` |
| http-endpoint | `POST /job-admin/run/{jobName}` | Triggers a job; blocked at ingress, called by CronJobs | `resource/JobController.kt`, `helm_deploy/hmpps-book-a-video-link-api/values.yaml` |
| http-endpoint | `POST /utility/publish` | Re-publish events; blocked at ingress | `resource/UtilityController.kt` |
| http-endpoint | `GET /health`, `GET /info` | Actuator, exposed at base path `/` | `src/main/resources/application.yml` |
| other | `/queue-admin/*`, SAR endpoints | Provided by the `hmpps-sqs` starter (queue admin role `BOOK_A_VIDEO_LINK_ADMIN`) and the SAR library (`SubjectAccessRequestService` implements `HmppsPrisonSubjectAccessRequestService`); routes defined in libraries, not this repo | `application.yml`, `service/sar/SubjectAccessRequestService.kt` |

Swagger UI is disabled in `application.yml` (`springdoc.swagger-ui.enabled: false`) and the README links to the dev instance.

### Events published

Published by `OutboundEventsPublisher` to the SNS topic with id `domainevents` (`HMPPS_SQS_TOPICS_DOMAINEVENTS_ARN` from the `hmpps-domain-events-topic` secret), with message attribute `eventType`. Payload: `eventType`, `description`, `version` "1", `occurredAt`, `additionalInformation`.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| topic | `book-a-video-link.video-booking.created` | `{videoBookingId}` | `service/events/DomainEvents.kt` |
| topic | `book-a-video-link.video-booking.amended` | `{videoBookingId}` | `service/events/DomainEvents.kt` |
| topic | `book-a-video-link.video-booking.cancelled` | `{videoBookingId}` | `service/events/DomainEvents.kt` |
| topic | `book-a-video-link.appointment.created` | `{appointmentId}` | `service/events/DomainEvents.kt` |

### Data stores

| Kind | Name | Details | Evidence |
|---|---|---|---|
| datastore | PostgreSQL database (`DB_SERVER`, `DB_NAME`) | Owned by this service; migrations in `src/main/resources/migrations` | `application.yml`, [data model](data-model.md) |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| topic | `prisoner-offender-search.prisoner.released` | Cancels future bookings on release or transfer | `service/events/DomainEvents.kt`, `handlers/PrisonerReleasedEventHandler.kt` |
| topic | `prisoner-offender-search.prisoner.received` | Handled by `PrisonerReceivedEventHandler` | `service/events/DomainEvents.kt` |
| topic | `prison-offender-events.prisoner.merged` | Prisoner number merge | `service/events/DomainEvents.kt` |
| topic | `prison-offender-events.prisoner.video-appointment.cancelled` | Video appointment cancelled in NOMIS-side events | `service/events/DomainEvents.kt` |
| topic | `prison-offender-events.prisoner.appointments-changed` | Appointments changed | `service/events/DomainEvents.kt` |
| topic | `domainevents` queue `bvls` (DLQ `bvls` dead-letter) | `@SqsListener("bvls")` also receives own `book-a-video-link.*` events | `service/events/InboundEventsListener.kt`, `application-localstack.yml` |
| service | `hmpps-auth` | `${api.base.url.hmpps-auth}`: `/.well-known/jwks.json`, `/oauth/token` | `application.yml` |
| service | `activities-appointments` | `POST /appointment-series`, `POST /appointments/{prisonCode}/search`, `PUT /appointments/{appointmentId}/cancel`, `PATCH /appointments/{appointmentId}` | `client/activitiesappointments/ActivitiesAppointmentsClient.kt` |
| service | `locations-inside-prison` | `GET /locations/{id}`, `GET /locations/non-residential/prison/{prisonCode}/service/{serviceType}` | `client/locationsinsideprison/LocationsInsidePrisonClient.kt` |
| service | `manage-users` | `GET /users/{username}`, `/users/{username}/email`, `/externalusers/{userId}/groups` | `client/manageusers/ManageUsersClient.kt` |
| service | `prisoner-search` | `GET /prisoner/{prisonerNumber}`, `POST /prisoner-search/prisoner-numbers`, attribute search | `client/prisonersearch/PrisonerSearchClient.kt` |
| service | `official-visits-api` | `POST /official-visit/prison/{prisonCode}/find-by-criteria` | `client/officialvisits/OfficialVisitsClient.kt` |
| service | GOV.UK Notify | Emails via `NotificationClient`; templates configured under `notify.templates` | `service/emails/GovNotifyEmailService.kt`, `application.yml` |
| datastore | PostgreSQL | JDBC with `sslmode=${DB_SSL_MODE}` | `application.yml` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | HMPPS auth/web client helpers | `build.gradle.kts` |
| package | `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` | SQS/SNS | `build.gradle.kts` |
| package | `uk.gov.service.notify:notifications-java-client` | GOV.UK Notify | `build.gradle.kts` |
| package | `com.googlecode.libphonenumber:libphonenumber` | Phone validation | `build.gradle.kts` |

### Configuration and secrets (names only)

Set through Kubernetes secrets in `helm_deploy/hmpps-book-a-video-link-api/values.yaml`: `SYSTEM_CLIENT_ID`, `SYSTEM_CLIENT_SECRET`, `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASS`, `NOTIFY_API_KEY`, `HMPPS_SQS_TOPICS_DOMAINEVENTS_ARN`, `HMPPS_SQS_QUEUES_BVLS_QUEUE_NAME`, `HMPPS_SQS_QUEUES_BVLS_DLQ_NAME`, `FEATURE_PROBATION_ONLY_PRISONS`, `FEATURE_COURT_ONLY_PRISONS`, `ADMINISTRATION_EMAILS`, `APPLICATIONINSIGHTS_CONNECTION_STRING`. Per environment (`helm_deploy/values-*.yaml`): `API_BASE_URL_ACTIVITIES_APPOINTMENTS`, `API_BASE_URL_HMPPS_AUTH`, `API_BASE_URL_LOCATIONS_INSIDE_PRISON`, `API_BASE_URL_MANAGE_USERS`, `API_BASE_URL_PRISONER_SEARCH`, `API_BASE_URL_OFFICIAL_VISITS`, `BVLS_FRONTEND_URL`.
