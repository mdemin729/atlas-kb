---
title: Glossary
summary: Domain terms and project-specific names used in the SAR API (SAR, claim, overdue, service configuration, template version, G1-G3, ShedLock).
order: 80
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/models
  - src/main/resources/application.yml
---

# Glossary

| Term | Meaning |
|---|---|
| SAR (Subject Access Request) | A request for all personal data held about a person (identified by NOMIS id or nDelius case reference id). Entity `SubjectAccessRequest`. |
| `sarCaseReferenceNumber` | The caseworker's reference for the SAR, searchable in list endpoints. |
| NOMIS / nDelius | Prison and probation case systems; `nomisId` and `ndeliusCaseReferenceId` are mutually exclusive subject identifiers. |
| Service / product | A downstream HMPPS application that holds data and exposes a SAR endpoint; represented by `ServiceConfiguration`. `productId` `DPS083` in Helm is this API's own id. |
| Category | `PRISON` or `PROBATION` (`ServiceCategory`). |
| Claim | A worker's time-limited lock on a Pending SAR: `claimDateTime` plus `claimAttempts`; reclaimable after 30 minutes. |
| Pending / Completed / Errored / Cancelled | `Status` values. |
| Overdue | Derived, not stored: Pending older than 12 h (configurable). |
| Timed out | Pending older than 48 h, forced to Errored by `ReportsTimedOutAlert`. |
| Archive | Moving a SAR older than 7 days to `subject_access_request_archive` after deleting its document; deleted after 365 days. |
| Template / template version | Mustache template, owned by each service, used to render its data into the report; versions tracked by SHA-256 hash with status PENDING or PUBLISHED. |
| Template migrated | Flag meaning a service has moved to the template-based report; only such services are health-checked. |
| Template health | HEALTHY, UNHEALTHY or NOT_MIGRATED comparison of live template hash to registered version. |
| Suspended | Service temporarily excluded; toggling sends Notify and Slack messages. |
| Document API / document-storage | External service that stores generated report files, keyed by the SAR id. |
| Worker | `hmpps-subject-access-request-worker`: claims requests, calls services, renders and uploads reports. |
| G1, G2, G3 | Placeholder service names whose URLs come from env vars and whose health detail is hidden (`SarServicesHealthIndicator`); the real names are not disclosed in the repository. |
| ShedLock | Library giving cluster-wide single execution of `@Scheduled` jobs through the `shedlock` table. |
| `sar-client` | The OAuth2 client registration used for all outbound calls. |
