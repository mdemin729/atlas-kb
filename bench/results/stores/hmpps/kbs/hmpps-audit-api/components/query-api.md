---
title: Query API (REST resources and security)
summary: The REST controllers for searching audit events - paged Postgres search, asynchronous Athena queries, roles and scopes, validation rules, self-auditing and error responses.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/StaffAuditResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/PrisonerAuditResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/PersonOnProbationAuditResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/resource/PartitionRepairController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/model/AuditFilterDto.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/model/AuditQueryRequest.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/model/AuditQueryRequestValidator.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/model/AuditQueryResponse.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/config/HmppsAuditApiExceptionHandler.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/config/ResourceServerConfiguration.kt
---

# Query API (REST resources and security)

The full endpoint inventory is in [Interfaces](../interfaces.md). This page explains how the endpoints behave.

## Two ways to read audit events

| Mode | Endpoints | Backing store | Response |
|---|---|---|---|
| Paged search | `POST /audit/paged`, `/audit/prisoner/paged`, `/audit/persononprobation/paged` | Postgres `audit_event` of the type's schema | Synchronous `Page<AuditDto>` |
| Athena query | `POST /audit/query` then `GET /audit/query/{id}`; prisoner equivalents | S3 Parquet via Athena | Asynchronous `AuditQueryResponse` |

Person-on-probation has no Athena endpoints. They are commented out in `PersonOnProbationAuditResource.kt:71-110`.

## Security model

The service is an OAuth2 resource server. JWTs are validated against hmpps-auth's JWKS, and `hmpps-kotlin-spring-boot-starter` supplies the configuration. Method security uses `@PreAuthorize`:

| Endpoint group | Required authority |
|---|---|
| Staff paged / query poll / partition repair | `ROLE_AUDIT` |
| Staff Athena query trigger | `ROLE_AUDIT` and `SCOPE_read` |
| Staff deprecated insert | `ROLE_AUDIT` and `SCOPE_write` |
| Prisoner endpoints | `ROLE_PRISONER_AUDIT` (+ `SCOPE_read` / `SCOPE_write` as above) |
| Person-on-probation endpoints | `ROLE_PERSON_ON_PROBATION_AUDIT` (+ `SCOPE_write` for insert) |
| `/internal/integration-test/**`, `/internal/dev-testing/**` | `ROLE_AUDIT_INTEGRATION_TEST` |
| `/queue-admin/*` (library) | `ROLE_AUDIT_API_QUEUE_ADMIN` |
| `/queue-admin/retry-all-dlqs` | none (`ResourceServerConfiguration.kt`), but nginx denies it at the ingress (`values.yaml:17-22`) |

### Service-scoped Athena results

On top of the role, Athena queries are filtered by the caller's `ROLE_QUERY_AUDIT__*` authorities (`AuditAthenaClient.getAuthorisedServices`). For example, `ROLE_QUERY_AUDIT__COURT_REGISTER` becomes service `court-register`: the prefix is stripped, the value lowercased, and `_` turned into `-`.

- With no such authority, the query is `WHERE 1 = 0` and always returns nothing.
- `ROLE_QUERY_AUDIT__ALL_SERVICES` (giving `all-services`) removes the `service IN (...)` filter.
- The derived list is echoed back as `authorisedServices` in the response.

Paged Postgres search applies **no** service scoping. Any `ROLE_AUDIT` holder can search all staff events.

## Request models and validation

`AuditFilterDto` (paged search). All fields are optional: `startDateTime`, `endDateTime` (instants, inclusive), `service`, `subjectId`, `subjectType`, `correlationId`, `who`, `what`. Each string must be 2-200 characters, except `who`, which allows 2-80. Paging uses the Spring `page`, `size` and `sort` query params, with a default size of 100.

`AuditQueryRequest` (Athena). `auditEventType` is required, plus `startDate`/`endDate` (`LocalDate`), `who`, `subjectId` and `subjectType`. `AuditQueryRequestValidator` enforces these rules:

- At least one of `startDate` and `endDate` must be present.
- Either `who`, or both `subjectId` and `subjectType`, must be supplied. `subjectId` and `subjectType` must be given together.
- Neither date may be in the future, and `startDate` must not be after `endDate`.
- The controller also requires `auditEventType` to match the endpoint (`EventTypeException` gives 400 "Incorrect event type used").

Missing dates are defaulted in `AuditAthenaClient.triggerQuery`: `startDate` falls back to `hmpps.audit.queriesStartDate` (2024-01-01) and `endDate` to today.

`AuditQueryResponse` has these fields: `queryExecutionId` (UUID), `queryState` (Athena `QueryExecutionState`), `authorisedServices`, `results` (`List<AuditDto>`, only when `SUCCEEDED`) and `executionTimeInMillis`.

## Self-auditing

Before it does any work, every read endpoint publishes an audit event to the staff queue through `AuditQueueService.sendAuditAuditEvent`:

| Endpoint | `what` | `details` |
|---|---|---|
| `*/paged` | `AUDIT_GET_ALL_PAGED` | serialised `AuditFilterDto` |
| `*/query` (trigger) | `AUDIT_GET_BY_USER` | serialised `AuditQueryRequest` |
| `*/query/{id}` (poll) | `AUDIT_GET_BY_USER` | the query execution id |

The other `AuditType` values (`AUDIT_GET_ALL`, `AUDIT_GET_BY_SERVICE`, `AUDIT_GET_BY_DATE`, `AUDIT_GET_BY_DATE_TIME_BETWEEN`) are not used by any current controller (`resource/model/AuditType.kt`).

## Deprecated insert endpoints

`POST /audit`, `/audit/prisoner` and `/audit/persononprobation` return 202 and only publish to the matching SQS queue. If the body has no `operationId`, the trace id (the second dash-separated element) is taken from the W3C `traceparent` header. `details` is cleansed as in the listener. These endpoints are hidden from OpenAPI and marked `@Deprecated("… should be sent via audit queue")`.

## Partition repair

`POST /audit/{auditEventType}/partition-repair` starts `MSCK REPAIR TABLE <db>.<table>` and returns a QUEUED `AuditQueryResponse`. Poll it at `GET /audit/query/partition-repair/{id}`; this poll does not fetch rows. See [S3 and Athena archive](athena-archive.md).

## Errors

`HmppsAuditApiExceptionHandler` maps:

- `ValidationException`, including `EventTypeException`, to 400 with `ErrorResponse {status, userMessage: "Validation failure: …", developerMessage}`.
- `MethodArgumentNotValidException` to 400 with `ValidationErrorResponse {status, errors: {field: message}}`.

All other errors fall through to the defaults from the HMPPS starter and Spring. `server.error.include-message: always` is set.
