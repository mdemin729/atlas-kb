---
title: Template versions and service registry
summary: How the SAR API registers downstream services, versions their Mustache templates by hash, monitors template drift and aggregates service health.
order: 60
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/services/ServiceConfigurationService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/services/TemplateVersionService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/services/TemplateVersionHealthService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/health/SarServicesHealthIndicator.kt
---

# Template versions and service registry

## Service registry

`service_configuration` rows (`models/ServiceConfiguration.kt`) list every HMPPS product service that can contribute data to a SAR: `serviceName` (unique), `label`, base `url`, `enabled`, `templateMigrated`, `category` (`PRISON` or `PROBATION`), `suspended`/`suspendedAt` and an optional `teamSlackChannelId`. Managed through `/api/services` (`ServicesController`, validation in `validateServiceConfigurationEntity`). `ServiceConfigurationService` enforces name uniqueness. Suspension is changed only through `PATCH /api/services/{id}/suspend` and triggers a Notify email plus a Slack alert; the general update deliberately ignores `suspended`. Results are sorted by `utils/ServiceConfigurationComparator.kt`.

Rows are seeded per environment with SQL in `scripts/db-data/` and, for dev, `src/main/resources/db/data/dev`.

## Template versions

The worker renders each service's JSON into a report using a Mustache template that the product service owns and exposes at `GET /subject-access-request/template`. This API tracks which template version is registered:

1. A team validates a file with `POST /api/templates/validate` (extension must be `.mustache`; syntax checked by `TemplateValidator` from `hmpps-subject-access-request-lib`).
2. `POST /api/templates/service/{id}` hashes the body with SHA-256 and stores a new `template_version` with status `PENDING`, version = latest + 1. Existing PENDING versions for that service are deleted first. The template text itself is not persisted.
3. Notify email and a Slack alert announce the new version.
4. How a version moves from `PENDING` to `PUBLISHED` is not done in this repository's controllers (not determined; `published_at` exists in the schema and `isTemplateHashValid` treats `PUBLISHED` specially).

## Health tracking

`UpdateTemplateVersionHealthStatus` (every 5 min) iterates services that are enabled and template-migrated, fetches the live template through `DynamicTemplateClient` and hashes it. `TemplateVersionService.isTemplateHashValid` accepts the hash if it equals the latest version, or, when the latest is still PENDING, the one before it. Result `HEALTHY` or `UNHEALTHY` is stored in `template_version_health_status`; status changes emit the `templateVersionHealthStatusUpdated` event. If the template cannot be fetched, the stored status is left unchanged. `TemplateVersionHealthAlert` then alerts on services unhealthy beyond the threshold.

## Aggregated service health

`SarServicesHealthIndicator` (bean `sarServiceApis`, part of `/health`) calls every registered service concurrently-sequentially (blocking, one by one) via `DynamicServicesClient`, using a normal health ping or, for names in `application.health.alt-services`, a `/health` endpoint returning `{"healthy": bool}`. It attaches a developer portal URL (`application.health.dev-portal.url`, set by `APPLICATION_HEALTH_DEV_PORTAL_URL`) and the template health status (`NOT_MIGRATED` when no status row exists). Services G1, G2, G3 have URLs from env vars and only their bare status is exposed. The indicator always reports `UP` overall.
