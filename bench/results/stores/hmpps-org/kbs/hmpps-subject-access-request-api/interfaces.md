---
title: Interfaces
summary: HTTP endpoints, roles, scheduled jobs and datastore the SAR API provides, and the Auth, Document API, reference-data APIs, Notify, Slack and libraries it consumes.
order: 20
provides:
  - kind: http-endpoint
    name: "POST /api/subjectAccessRequest"
    note: Create a SAR (exactly one of nomisId or ndeliusId); returns 201 with the new id
  - kind: http-endpoint
    name: "GET /api/subjectAccessRequest/{id}"
  - kind: http-endpoint
    name: "GET /api/subjectAccessRequests"
    note: Query unclaimed, search, pageNumber, pageSize
  - kind: http-endpoint
    name: "GET /api/totalSubjectAccessRequests"
  - kind: http-endpoint
    name: "GET /api/report"
    note: Streams the finished report fetched from the Document API; query id
  - kind: http-endpoint
    name: "PATCH /api/subjectAccessRequests/{id}/claim"
    note: Worker claims a request; 400 if already claimed within 30 minutes
  - kind: http-endpoint
    name: "PATCH /api/subjectAccessRequests/{id}/complete"
  - kind: http-endpoint
    name: "POST /api/subjectAccessRequests/{id}/service-errors"
    note: Needs ROLE_SAR_DATA_ACCESS; worker reports a failed service call
  - kind: http-endpoint
    name: "GET /api/subjectAccessRequests/overdue"
    note: ROLE_SAR_SUPPORT
  - kind: http-endpoint
    name: "GET /api/subjectAccessRequests/summary"
    note: ROLE_SAR_SUPPORT
  - kind: http-endpoint
    name: "POST /api/subjectAccessRequests/{id}/duplicate"
    note: ROLE_SAR_SUPPORT
  - kind: http-endpoint
    name: "GET /api/admin/subjectAccessRequests"
    note: ROLE_SAR_ADMIN_ACCESS
  - kind: http-endpoint
    name: "PATCH /api/admin/subjectAccessRequests/{id}/restart"
  - kind: http-endpoint
    name: "PUT /api/admin/subjectAccessRequests/{id}/cancel"
  - kind: http-endpoint
    name: "GET /api/services"
  - kind: http-endpoint
    name: "POST /api/services"
  - kind: http-endpoint
    name: "PUT /api/services/{id}"
  - kind: http-endpoint
    name: "PATCH /api/services/{id}/suspend"
  - kind: http-endpoint
    name: "GET /api/templates/service/{id}"
  - kind: http-endpoint
    name: "POST /api/templates/service/{id}"
    note: Multipart upload of a Mustache template; creates a new template version
  - kind: http-endpoint
    name: "POST /api/templates/validate"
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /info"
  - kind: datastore
    name: "subject_access_request"
    note: Owned PostgreSQL schema (plus request_service_detail, service_configuration, template_version, template_version_health_status, archive tables)
consumes:
  - kind: service
    name: "hmpps-auth"
    note: JWKS at /.well-known/jwks.json and token endpoint /oauth/token (client_credentials)
  - kind: service
    name: "document-storage"
    note: Document API; GET /documents/{id}/file and DELETE /documents/{id}/purge
  - kind: http-endpoint
    name: "GET /documents/{id}/file"
  - kind: http-endpoint
    name: "DELETE /documents/{id}/purge"
  - kind: service
    name: "prison-register"
  - kind: http-endpoint
    name: "GET /prisons/names"
  - kind: service
    name: "external-users-api"
  - kind: http-endpoint
    name: "GET /users/lastnames"
    note: Called on external-users-api and nomis-user-roles-api
  - kind: service
    name: "nomis-user-roles-api"
  - kind: service
    name: "sar-and-delius-api"
  - kind: http-endpoint
    name: "GET /user"
    note: sar-and-delius-api probation user names
  - kind: service
    name: "locations-api"
  - kind: http-endpoint
    name: "GET /locations"
  - kind: service
    name: "nomis-mappings-api"
  - kind: http-endpoint
    name: "POST /api/locations/dps"
  - kind: service
    name: "manage-users-api"
  - kind: http-endpoint
    name: "GET /users/{username}"
    note: Resolves a username to a full name for Notify emails
  - kind: http-endpoint
    name: "GET /subject-access-request/template"
    note: Called on every registered product service (service_configuration.url)
  - kind: service
    name: "GOV.UK Notify"
  - kind: service
    name: "Slack"
    note: Slack Web API via the bot token SAR_SLACK_BOT_AUTH_TOKEN
  - kind: service
    name: "Sentry"
  - kind: service
    name: "Azure Application Insights"
  - kind: datastore
    name: "shedlock"
    note: Table used for distributed scheduler locks
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-subject-access-request-lib"
    note: Supplies TemplateValidator and SubjectAccessRequestTemplateValidationException
  - kind: package
    name: "uk.gov.service.notify:notifications-java-client"
  - kind: package
    name: "net.javacrumbs.shedlock:shedlock-spring"
  - kind: package
    name: "com.slack.api:slack-api-client"
  - kind: package
    name: "io.sentry:sentry-spring-boot-4"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
---

# Interfaces

Everything that crosses the boundary of `hmpps-subject-access-request-api`. See [Architecture](architecture.md) for how the parts fit and [Flows](flows.md) for sequences.

## Provides

### HTTP API

All routes require an HMPPS Auth JWT (resource server, JWKS from `${hmpps-auth.url}/.well-known/jwks.json`). Role checks are `@PreAuthorize` annotations on each controller.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /api/subjectAccessRequest` | Body `CreateSubjectAccessRequestEntity` (dateFrom, dateTo, sarCaseReferenceNumber, services, nomisId or ndeliusId). Exactly one subject id is allowed. Unknown service names give 400. Returns 201 with the id as a string. Roles `ROLE_SAR_USER_ACCESS` or `ROLE_SAR_DATA_ACCESS` | `controllers/SubjectAccessRequestController.kt:55` |
| http-endpoint | `GET /api/subjectAccessRequest/{id}` | One request; 404 if absent. Also allows `ROLE_SAR_ADMIN_ACCESS` | `SubjectAccessRequestController.kt:174` |
| http-endpoint | `GET /api/subjectAccessRequests` | List. `unclaimed=true` returns requests not claimed in the last 30 minutes (used by workers); otherwise search and paged, newest first | `SubjectAccessRequestController.kt:183` |
| http-endpoint | `GET /api/totalSubjectAccessRequests` | Count matching `search` | `SubjectAccessRequestController.kt:236` |
| http-endpoint | `GET /api/report?id=` | Proxies the report file from the Document API and records `lastDownloaded`; 404 "Report Not Found" if missing | `SubjectAccessRequestController.kt:283` |
| http-endpoint | `PATCH /api/subjectAccessRequests/{id}/claim` | 200 on success, 400 if the update affected 0 rows | `SubjectAccessRequestController.kt:356` |
| http-endpoint | `PATCH /api/subjectAccessRequests/{id}/complete` | Pending to Completed; 0 rows (already complete or cancelled) gives 400; Errored purges the document and returns 400 | `SubjectAccessRequestController.kt:408` |
| http-endpoint | `POST /api/subjectAccessRequests/{id}/service-errors` | 204; records a failed service call, sends a rate-limited Slack alert. `ROLE_SAR_DATA_ACCESS` only | `SubjectAccessRequestController.kt:460` |
| http-endpoint | `GET /api/subjectAccessRequests/overdue` | Pending requests older than the overdue threshold. `ROLE_SAR_SUPPORT` | `SubjectAccessRequestController.kt:517` |
| http-endpoint | `GET /api/subjectAccessRequests/summary` | Backlog and overdue counts with alert thresholds. `ROLE_SAR_SUPPORT` | `SubjectAccessRequestController.kt:549` |
| http-endpoint | `POST /api/subjectAccessRequests/{id}/duplicate` | Copies a request as a new Pending one. `ROLE_SAR_SUPPORT` | `SubjectAccessRequestController.kt:652` |
| http-endpoint | `GET /api/admin/subjectAccessRequests` | Admin summary with counts and status filters (completed, errored, overdue, pending). `ROLE_SAR_ADMIN_ACCESS` | `controllers/AdminController.kt:37` |
| http-endpoint | `PATCH /api/admin/subjectAccessRequests/{id}/restart` | Errored to Pending, resets `requestDateTime` | `AdminController.kt:93` |
| http-endpoint | `PUT /api/admin/subjectAccessRequests/{id}/cancel` | Pending to Cancelled; other statuses give 409 | `AdminController.kt:136` |
| http-endpoint | `GET /api/services` | Registered services (`ServiceInfo`). Roles USER, DATA, SUPPORT or REGISTER_TEMPLATE | `controllers/ServicesController.kt:36` |
| http-endpoint | `POST /api/services` | Create service configuration. `ROLE_SAR_ADMIN_ACCESS` or `ROLE_SAR_SUPPORT` | `ServicesController.kt:82` |
| http-endpoint | `PUT /api/services/{id}` | Update service configuration (name must stay unique) | `ServicesController.kt:140` |
| http-endpoint | `PATCH /api/services/{id}/suspend?suspended=` | Suspend or unsuspend; sends Notify email and Slack alert | `ServicesController.kt:238` |
| http-endpoint | `GET /api/templates/service/{id}` | Template versions for a service. Roles DATA, SUPPORT or REGISTER_TEMPLATE | `controllers/TemplateVersionController.kt:45` |
| http-endpoint | `POST /api/templates/service/{id}` | Multipart `file`; stores SHA-256 hash, not the body; notifies by email and Slack | `TemplateVersionController.kt:114` |
| http-endpoint | `POST /api/templates/validate` | Multipart `file` must end in `.mustache`; syntax-checked by `TemplateValidator` | `TemplateVersionController.kt:197` |
| http-endpoint | `POST /api/developer-tools/send-slack-diagnostic` | Only when `application.dev-tools.enabled=true`; rate limited; `ROLE_SAR_ADMIN_ACCESS` | `controllers/DeveloperToolsController.kt:27` |
| http-endpoint | `GET /health`, `GET /info` | Actuator at root path; health includes the `sarServiceApis` component listing every registered service | `application.yml` (`management`), `health/SarServicesHealthIndicator.kt` |
| other | Swagger UI / OpenAPI | Disabled in `application.yml` (`springdoc.*.enabled: false`); README links a dev Swagger UI, so it is presumably enabled per environment (not determined) | `application.yml`, `README.md` |

Roles seen in code: `ROLE_SAR_USER_ACCESS`, `ROLE_SAR_DATA_ACCESS`, `ROLE_SAR_ADMIN_ACCESS`, `ROLE_SAR_SUPPORT`, `ROLE_SAR_REGISTER_TEMPLATE`. The README additionally lists `ROLE_DOCUMENT_TYPE_SAR`, `ROLE_DOCUMENT_READER` and `ROLE_DOCUMENT_WRITER`, which are not referenced in this repository's controllers.

### Scheduled jobs

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other | `archiveExpiredRequests` | Hourly: delete document for requests older than 7 days, then move rows to the archive table. ShedLock | `timed/ArchiveExpiredRequests.kt` |
| other | `deleteArchivedRequests` | Hourly: drop archive rows older than 365 days. ShedLock | `timed/DeleteArchivedRequests.kt` |
| other | user, prison, location name refresh | Daily (locations weekly); no ShedLock | `timed/Update*NameData.kt` |
| other | `updateTemplateVersionHealth` | Every 5 min | `timed/UpdateTemplateVersionHealthStatus.kt` |
| other | alert jobs | Overdue, timed-out, backlog, template health | `timed/alerts/` |

Details are in [Scheduled jobs and alerts](components/scheduled-jobs-and-alerts.md).

### Datastore

| Kind | Name | Details | Evidence |
|---|---|---|---|
| datastore | PostgreSQL database (`DATABASE_NAME`) | Tables owned by this service; see [Data model](data-model.md) | `src/main/resources/db/migration` |

No topics or queues are published or consumed; coordination with the worker is through the HTTP claim/complete protocol.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` (`HMPPS_AUTH_URL`) | JWT validation via JWKS; client_credentials token for registration `sar-client` | `application.yml`, `config/OAuth2AuthorizedCustomConfiguration.kt` |
| service | `document-storage` (`DOCUMENT_STORAGE_URL`, prod host `document-api.hmpps.service.justice.gov.uk`) | `GET /documents/{id}/file`, `DELETE /documents/{id}/purge`, header `Service-Name: DPS-Subject-Access-Requests`; 250 MB in-memory codec limit | `client/DocumentStorageClient.kt`, `config/WebClientConfiguration.kt:35` |
| service | `prison-register` | `GET /prisons/names` to refresh `prison_detail` | `client/PrisonRegisterClient.kt` |
| service | `external-users-api` | `GET /users/lastnames` to refresh `user_detail` | `client/UserDetailsClient.kt:15` |
| service | `nomis-user-roles-api` | `GET /users/lastnames` | `UserDetailsClient.kt:21` |
| service | `sar-and-delius-api` (prod host `subject-access-requests-and-delius.hmpps.service.justice.gov.uk`) | `GET /user` | `UserDetailsClient.kt:27` |
| service | `locations-api` (prod host `locations-inside-prison...`) | `GET /locations?page&size` (page size 50) | `client/LocationsClient.kt` |
| service | `nomis-mappings-api` (prod host `nomis-sync-prisoner-mapping...`) | `POST /api/locations/dps` | `client/NomisMappingsClient.kt` |
| service | `manage-users-api` | `GET /users/{username}`; falls back to username on error | `client/ManageUsersApiClient.kt` |
| service | Registered product services | For each `service_configuration.url`: health ping (or `/health` returning `{healthy}` for names in `application.health.alt-services`, currently `hmpps-book-secure-move-api`) and `GET /subject-access-request/template`. URLs for services G1, G2, G3 come from `G1_API_URL`, `G2_API_URL`, `G3_API_URL` | `client/DynamicServicesClient.kt`, `client/DynamicTemplateClient.kt`, `health/SarServicesHealthIndicator.kt` |
| service | GOV.UK Notify | Emails for new template version, suspend and unsuspend; key `APPLICATION_NOTIFY_KEY`; recipients `APPLICATION_NOTIFY_*_EMAIL_ADDRESSES` | `services/NotificationService.kt`, `config/NotificationConfig.kt` |
| service | Slack | Alerts via bot token `SAR_SLACK_BOT_AUTH_TOKEN`; channels `TEMPLATE_ALERT_SLACK_CHANNEL_IDS`, `DEV_HELP_SLACK_CHANNEL_ID`, per-service `team_slack_channel_id` | `client/SlackApiClient.kt`, `services/SlackNotificationService.kt` |
| service | Sentry | `SENTRY_DSN`, `SENTRY_ENV` | `application.yml`, `README.md` |
| service | Azure Application Insights | `APPLICATIONINSIGHTS_CONNECTION_STRING`; custom events such as `createSubjectAccessRequest` | `applicationinsights.json`, `controllers/SubjectAccessRequestController.kt` |
| datastore | PostgreSQL | `DATABASE_ENDPOINT`, `DATABASE_NAME`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` (from secret `rds-instance-output`); H2 at test time | `application.yml`, `helm_deploy/hmpps-subject-access-request-api/values.yaml` |
| package | `hmpps-kotlin-spring-boot-starter` 3.1.0 | auth, WebClient helpers, `ErrorResponse`, `HealthPingCheck` | `build.gradle.kts:24` |
| package | `hmpps-subject-access-request-lib` 2.10.0 | `TemplateValidator` | `build.gradle.kts:40` |
| package | `notifications-java-client`, `shedlock-spring`, `shedlock-provider-jdbc-template`, `slack-api-client`, `sentry-spring-boot-4`, `springdoc-openapi-starter-webmvc-ui`, `guava`, `commons-io` | runtime libraries | `build.gradle.kts` |

### Required configuration (names only)

`API_CLIENT_ID`, `API_CLIENT_SECRET` (the `api.client.id` / `api.client.secret` properties), `HMPPS_AUTH_URL`, `DOCUMENT_STORAGE_URL`, `EXTERNAL_USERS_API_URL`, `NOMIS_USER_ROLES_API_URL`, `SAR_AND_DELIUS_API_URL`, `LOCATIONS_API_URL`, `NOMIS_MAPPINGS_API_URL`, `MANAGE_USERS_API_URL`, `G1_API_URL`, `G2_API_URL`, `G3_API_URL`, `APPLICATION_HEALTH_DEV_PORTAL_URL`, `APPLICATION_APPINSIGHTS_SUBSCRIPTIONID`, `APPLICATION_APPINSIGHTS_RESOURCEGROUP`, `APPLICATION_APPINSIGHTS_INSTANCENAME`, plus the secrets listed above. Note `application.yml` has a malformed placeholder `G1-api.url: ${G1_API_URL)` (closing parenthesis), which looks like a typo.
