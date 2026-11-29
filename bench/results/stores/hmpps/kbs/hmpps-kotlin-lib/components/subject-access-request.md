---
title: Subject access request (SAR) endpoints
summary: How implementing a HmppsSubjectAccessRequestService interface adds GET /subject-access-request and the optional /subject-access-request/template endpoint, with their roles, parameters, status codes and response schema.
order: 50
sources:
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/sar/HmppsSubjectAccessRequestController.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/sar/HmppsSubjectAccessRequestReactiveController.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/sar/HmppsSubjectAccessRequestService.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/sar/HmppsSubjectAccessRequestReactiveService.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/sar/HmppsSubjectAccessRequestContent.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/sar/HmppsSubjectAccessRequestTemplateController.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/sar/HmppsSubjectAccessRequestReactiveTemplateController.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/common/ErrorResponse.kt
  - readme-contents/SubjectAccessRequestEndpoint.md
  - test-app/src/main/kotlin/uk/gov/justice/digital/hmpps/testapp/service/SubjectAccessRequestService.kt
---

# Subject access request (SAR) endpoints

People in prison or on probation have the right to a copy of the personal data held about them, which is a subject access request (SAR). Every HMPPS service that stores such data must expose a standard endpoint that the central SAR service calls to collect it. The library provides that endpoint as a ready-made controller. The host only implements a service interface.

## Activation

The controllers are listed in `AutoConfiguration.imports` and are guarded by `@ConditionalOnBean`:

| Controller | Activated when the host has a bean of | Extra condition |
|---|---|---|
| `HmppsSubjectAccessRequestController` | `HmppsSubjectAccessRequestService` | none |
| `HmppsSubjectAccessRequestReactiveController` | `HmppsSubjectAccessRequestReactiveService` | none |
| `HmppsSubjectAccessRequestTemplateController` | `HmppsSubjectAccessRequestService` | `hmpps.sar.template.enabled=true` |
| `HmppsSubjectAccessRequestReactiveTemplateController` | `HmppsSubjectAccessRequestReactiveService` | `hmpps.sar.template.enabled=true` |

If no service interface is implemented, no endpoint is created.

## Service interfaces to implement

Servlet (`sar/HmppsSubjectAccessRequestService.kt`), plain functions:

| Interface | Method | Use when the service holds |
|---|---|---|
| `HmppsPrisonSubjectAccessRequestService` | `getPrisonContentFor(prn, fromDate, toDate)` | prison data only, keyed by NOMIS prison number |
| `HmppsProbationSubjectAccessRequestService` | `getProbationContentFor(crn, fromDate, toDate)` | probation data only, keyed by nDelius case reference number |
| `HmppsPrisonProbationSubjectAccessRequestService` | `getContentFor(prn?, crn?, fromDate, toDate)` | both |

The reactive versions in `sar/HmppsSubjectAccessRequestReactiveService.kt` have the same names with a `Reactive` suffix before `Service`, and their methods are `suspend`. All methods return `HmppsSubjectAccessRequestContent?`, where `null` means no content.

## `GET /subject-access-request`

| Aspect | Value |
|---|---|
| Produces | `application/json` |
| Authorisation | `@PreAuthorize`: `hasRole('SAR_DATA_ACCESS')`, or `hasAnyRole('SAR_DATA_ACCESS', <hmpps.sar.additionalAccessRole>)` when that property is set |
| Query parameters | `prn` (NOMIS Prison Reference Number), `crn` (nDelius Case Reference Number), `fromDate`, `toDate` (ISO `LocalDate`, optional) |
| OpenAPI tag | `Subject Access Request` |

Dispatch logic (`HmppsSubjectAccessRequestController.kt:91-111`):

```mermaid
flowchart TD
  start["Request"] --> both{"prn and crn both blank?"}
  both -->|"yes"| r400["400 ErrorResponse<br/>One of prn or crn must be supplied."]
  both -->|"no"| prison{"Prison service and prn present?"}
  prison -->|"yes"| callP["getPrisonContentFor"]
  prison -->|"no"| prob{"Probation service and crn present?"}
  prob -->|"yes"| callC["getProbationContentFor"]
  prob -->|"no"| pp{"PrisonProbation service?"}
  pp -->|"yes"| callB["getContentFor"]
  pp -->|"no"| r209["209 identifier not recognised"]
  callP --> res{"content null?"}
  callC --> res
  callB --> res
  res -->|"yes"| r204["204 No Content"]
  res -->|"no"| r200["200 HmppsSubjectAccessRequestContent"]
```

The non-standard **209** status tells the SAR service that this service does not handle the identifier type it was given, for example a CRN sent to a prison-only service.

### Response schema

`HmppsSubjectAccessRequestContent` (`sar/HmppsSubjectAccessRequestContent.kt`):

| Field | Type | Notes |
|---|---|---|
| `content` | `Any` | Free-form, service-specific JSON |
| `attachments` | `List<Attachment>?` | Optional |
| `Attachment.attachmentNumber` | `Int` | Matches references in `content` |
| `Attachment.name`, `contentType`, `url`, `filename` | `String` | `url` is where the SAR service downloads the file |
| `Attachment.filesize` | `Int?` | Bytes |
| `Attachment.headers` | `List<AttachmentHeader>?` | `name`/`value` pairs to send when fetching `url` |

Errors use `ErrorResponse` (`common/ErrorResponse.kt`): `status`, `errorCode`, `userMessage`, `developerMessage`, `moreInfo`.

## `GET /subject-access-request/template`

The SAR service renders raw SAR data into a PDF using Mustache templates. This endpoint lets each service own its template and serve it from its own repository. It is **off by default** to avoid a breaking change.

| Property | Meaning |
|---|---|
| `hmpps.sar.template.enabled` | `true` registers the controller |
| `hmpps.sar.template.path` | Classpath resource path, for example `/sar-templates/test_template.mustache` in `test-app/src/test/resources/application-test.yml` |

Behaviour (`HmppsSubjectAccessRequestTemplateController.kt`):

- `@PostConstruct validateTemplateConfiguration()` throws `IllegalStateException` at startup if the path is blank or `ClassPathResource(path)` does not exist.
- On each request the template is read as UTF-8 with `getResourceAsStream` and returned as `text/plain` with status 200.
- Read failures are logged and return 500 with a JSON `ErrorResponse`.
- It uses the same `SAR_DATA_ACCESS` / `additionalAccessRole` authorisation as the data endpoint.

Different templates per environment are supported by overriding `hmpps.sar.template.path`.

## Testing guidance

`test-app` contains `SubjectAccessRequestServiceSampleTest` and `SubjectAccessRequestSampleIntegrationTest`, which the README points to as templates for service teams. The sample service `test-app/.../service/SubjectAccessRequestService.kt` returns content only for prison numbers that start with `A`.
