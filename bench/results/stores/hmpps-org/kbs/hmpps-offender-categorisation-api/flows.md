---
title: Runtime flows
summary: Sequence diagrams for release-event cancellation, nightly risk polling, security review submission and subject access requests.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/listener/PrisonerEventListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/services/PrisonerEventService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/services/FormService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/services/risk/PrisonerRiskPoller.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/services/SubjectAccessRequestService.kt
---

# Runtime flows

## Prisoner released: cancel in-flight categorisations

```mermaid
sequenceDiagram
  participant q as SQS domaineventsqueue
  participant l as PrisonerEventListener
  participant ps as prisoner-search
  participant fs as FormService
  participant db as form-builder DB
  participant pa as prison-api
  q->>l: SNS Notification prisoner-offender-search.prisoner.released
  l->>fs: handleRelease (via PrisonerEventService)
  Note over l: only reason RELEASED is handled
  l->>ps: GET /prisoner/{nomsNumber}
  alt status is INACTIVE OUT
    fs->>db: find forms not APPROVED or CANCELLED
    fs->>db: set status CANCELLED_AFTER_RELEASE and clear form_response
    fs->>pa: PUT /api/offender-assessments/category/{bookingId}/inactive?status=PENDING
  end
```

The same cancellation is available in bulk via `GET /released-prisoners-with-active-categorisations/update`, which pages through active forms (50 at a time), asks prisoner-search, and cancels for prisoners no longer in prison (without deleting `form_response`). `/report` only logs.

## Nightly risk poll

CronJob `poll-prisoners-risk-profile` (02:15) curls `/prisoner-risk-calculation/poll-prisons`; the request stays open for the whole run. Steps are in [Risk profiling](components/risk-profiling.md).

```mermaid
sequenceDiagram
  participant cj as CronJob
  participant p as PrisonerRiskPoller
  participant reg as prison-register
  participant ps as prisoner-search
  participant calc as PrisonerRiskCalculator
  participant db as DB
  cj->>p: GET /prisoner-risk-calculation/poll-prisons
  p->>reg: GET /prisons
  loop each prison, pages of 100
    p->>ps: GET /prisoner-search/prison/{id}
    loop each prisoner
      p->>calc: calculateRisk
      calc->>calc: alerts, incidents, VIPER
      p->>db: upsert prisoner_risk_profile
      p->>db: insert or update risk_change if material change
    end
  end
```

## Security review submission

`POST /security/review/{bookingId}` (role `SYSTEM_USER`) → `FormService.saveSecurityReview`: loads the latest non-excluded `form` for the booking (404-style `FormNotFoundException` otherwise), writes `securityReview` text into the form response, and if `submitted` sets status to the security-back status and records `securityReviewedBy` and date.

## Subject access request

`GET /subject-access-request?prn=` → starter library → `SubjectAccessRequestService.getPrisonContentFor` (read-only transaction). Filters each table by the date range; if no `form` rows match, returns null (HTTP 204). Otherwise assembles `SarResponse` (security referrals, lite categories, risk changes, next-review history, categorisation forms, previous risk profile) rendered with `template_hmpps-offender-categorisation-api.mustache`.
