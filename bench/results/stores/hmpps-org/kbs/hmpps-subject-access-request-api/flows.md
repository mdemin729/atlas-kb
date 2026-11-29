---
title: Flows
summary: Runtime sequences for the SAR API: request creation and worker claim/complete, report download, error timeout and alerts, template registration and health, and archiving.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/services/SubjectAccessRequestService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/controllers/SubjectAccessRequestController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/services/TemplateVersionHealthService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/timed/ArchiveExpiredRequests.kt
---

# Flows

## 1. Create, claim, complete

The API stores state; the worker (separate repository) does the rendering and calls back.

```mermaid
sequenceDiagram
  participant ui as SAR UI
  participant api as SAR API
  participant db as PostgreSQL
  participant worker as SAR worker
  participant docs as Document API

  ui->>api: POST /api/subjectAccessRequest
  api->>db: find service_configuration per service name
  api->>db: insert subject_access_request status Pending plus request_service_detail
  api-->>ui: 201 id
  worker->>api: GET /api/subjectAccessRequests?unclaimed=true
  api-->>worker: pending requests not claimed in last 30 min
  worker->>api: PATCH /api/subjectAccessRequests/id/claim
  api->>db: update claimDateTime and claimAttempts if older than 30 min
  Note over worker,docs: worker calls product services and uploads the report (outside this repo)
  worker->>api: PATCH /api/subjectAccessRequests/id/complete
  api->>db: status Pending to Completed
```

Validation: exactly one of `nomisId` / `ndeliusId`; `dateTo` defaults to today; unknown service names are rejected with 400 (`SubjectAccessRequestService.kt:61`). A claim or complete that updates 0 rows returns 400, which is how a second worker learns it lost the race.

## 2. Report download

```mermaid
sequenceDiagram
  participant ui as SAR UI
  participant api as SAR API
  participant docs as Document API
  participant db as PostgreSQL

  ui->>api: GET /api/report?id=uuid
  api->>docs: GET /documents/id/file with Service-Name header
  docs-->>api: file stream
  api->>db: update lastDownloaded
  api-->>ui: file with upstream content type
```

If the Document API returns 404, the controller answers 404 "Report Not Found". Other failures trigger a Slack alert (`sendDocumentApiCallFailedAlert`) from `DocumentStorageClient`. Note the controller buffers via `blockFirst()` on the flux (`SubjectAccessRequestController.kt:342`), and `getReport` logs heavily.

## 3. Service call failure and timeout

```mermaid
sequenceDiagram
  participant worker as SAR worker
  participant api as SAR API
  participant slack as Slack
  participant job as ReportsTimedOutAlert

  worker->>api: POST /api/subjectAccessRequests/id/service-errors
  api->>slack: rate-limited service call failed alert
  api-->>worker: 204
  job->>api: every 30 min find Pending older than 48h
  api->>api: set status Errored
  job->>slack: reports timed out alert
```

Overdue (Pending longer than 3 h, then 12 h) and backlog (more than 100 Pending) alerts run on their own schedules; see [Scheduled jobs and alerts](components/scheduled-jobs-and-alerts.md). Support can then `PATCH /api/admin/subjectAccessRequests/{id}/restart` to set an Errored request back to Pending.

## 4. Template registration and health

```mermaid
sequenceDiagram
  participant dev as Service team
  participant api as SAR API
  participant svc as Product service
  participant slack as Slack and Notify

  dev->>api: POST /api/templates/validate (file.mustache)
  dev->>api: POST /api/templates/service/id (file)
  api->>api: SHA-256 of body, delete PENDING versions, version = latest + 1
  api->>slack: new template version email and alert
  loop every 5 min per enabled templateMigrated service
    api->>svc: GET /subject-access-request/template
    api->>api: compare SHA-256 with latest (or previous if latest PENDING)
    api->>api: upsert template_version_health_status
  end
  api->>slack: alert for services UNHEALTHY longer than threshold
```

See [Template versions and service registry](components/template-versions-and-services.md).

## 5. Expiry and archiving

Hourly `ArchiveExpiredRequests` pages through SARs older than 7 days (100 per page), calls `DELETE /documents/{id}/purge` for each, and for those that returned 204 or 404 copies one `subject_access_request_archive` row per service and deletes the originals. Failures stay in place and emit an `DocumentStorageClientError` event. `DeleteArchivedRequests` removes archive rows older than 365 days.
