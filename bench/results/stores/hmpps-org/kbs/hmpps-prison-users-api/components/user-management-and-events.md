---
title: User management and domain events
summary: The /users endpoints (read, unlock, rename, change email, record sign-in) and how each publishes an HMPPS domain event to SNS after the change.
order: 50
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/prisonusersapi/resource/UserManagementResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/prisonusersapi/service/UserService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/prisonusersapi/service/SnsService.kt
  - async-api.yml
---

# User management and domain events

## Endpoints and behaviour

| Endpoint | Effect in `UserService` | Event |
|---|---|---|
| `PUT /users/{username}/unlock-user` | `user.status = ACTIVE`, `accountStatus = OPEN`, modified by the token principal | `prison-users.user.account.unlocked` |
| `PUT /users/{username}/change-name` | updates first/last name | `prison-users.user.name.updated` |
| `PUT /users/{username}/change-email` | clears all emails, adds the new one as primary | `prison-users.user.email.updated` |
| `POST /users/{username}/record-sign-in` | `lastLoggedIn = now` on the account | `prison-users.user.logon.date.recorded` |

Read endpoints (`/users/basic/**`, `/users/{username}`, `/users/{username}/caseloads`, `administered-by`) are in `resource/UserResource.kt` and `UserCaseloadManagementResource.kt`; `getCaseloads` removes the DPS caseload from the result. `modifiedBy` comes from `HmppsAuthenticationHolder.principal`. Writes take the per-user [sync lock](sync-and-locking.md).

`change-name` and `change-email` return `UserDetails` including the general and admin accounts (active ones only).

## Event publishing

`EventPublishService` builds a `HMPPSDomainEvent` (`eventType`, `description` = `"<username> <event description>"`, `occurredAt` ISO offset time, `version` 1, `additionalInformation {userId, legacyStaffId, username}`) and `SnsService` publishes it to the topic found by id `domainevents` through `hmpps-sqs`, with an `eventType` message attribute. The call is traced with an OpenTelemetry `@WithSpan("hmpps-domain-events-topic")`.

Failures are swallowed and logged (`EventPublishService.kt:25`): a successful 200 response does not guarantee the event was sent. Publishing is done from the controller after the service call returns, so it is outside the DB transaction.

Locally, `application-dev.yml` points the topic at LocalStack (`arn:aws:sns:eu-west-2:000000000000:hmpps-domain-events`).
