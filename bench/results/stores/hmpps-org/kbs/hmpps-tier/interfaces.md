---
title: Interfaces
summary: REST endpoints, domain events, datastores and upstream services that cross the hmpps-tier boundary, with the names used in code and Helm config.
order: 20
provides:
  - kind: http-endpoint
    name: "GET /v3/crn/{crn}/tier"
    note: Latest single-axis A-G tier; role HMPPS_TIER or PROBATION_INTEGRATION_ADMIN
  - kind: http-endpoint
    name: "POST /v3/crns/tier"
    note: Latest V3 tiers for up to 20 CRNs
  - kind: http-endpoint
    name: "GET /v3/crn/{crn}/tier/history"
  - kind: http-endpoint
    name: "GET /v3/crn/{crn}/tier/details"
  - kind: http-endpoint
    name: "GET /v3/crn/{crn}/tier/{calculationId}"
    note: Target of detailUrl in published events
  - kind: http-endpoint
    name: "GET /v3/tier-counts"
  - kind: http-endpoint
    name: "GET /v2/crn/{crn}/tier"
    note: Protect/change tier, e.g. A1 or B2S
  - kind: http-endpoint
    name: "POST /v2/crns/tier"
  - kind: http-endpoint
    name: "GET /v2/crn/{crn}/tier/history"
  - kind: http-endpoint
    name: "GET /v2/crn/{crn}/tier/details"
  - kind: http-endpoint
    name: "GET /v2/crn/{crn}/tier/{calculationId}"
  - kind: http-endpoint
    name: "GET /v2/tier-counts"
  - kind: http-endpoint
    name: "GET /crn/{crn}/tier"
    note: Deprecated unversioned alias of V2
  - kind: http-endpoint
    name: "POST /calculations"
    note: Queues recalculation of given CRNs, or all active CRNs if body empty; role ROLE_MANAGEMENT_TIER_UPDATE
  - kind: topic
    name: "tier.calculation.complete"
    note: Published to SNS topic hmppscalculationcompletetopic after every calculation
  - kind: topic
    name: "tier.calculation.changed"
    note: Published only when the tier result changed
  - kind: datastore
    name: "tier_calculation"
  - kind: datastore
    name: "tier_summary"
consumes:
  - kind: service
    name: "tier-to-delius"
    note: Probation Integration API; /tier-details/{crn} and /probation-cases
  - kind: service
    name: "hmpps-assess-risks-and-needs"
    note: ARNS; tier-assessment, predictors and sexually-motivated-offence endpoints
  - kind: service
    name: "hmpps-auth"
    note: OAuth2 token endpoint and JWKS
  - kind: service
    name: "flipt"
    note: Feature flags in namespace probation-integration
  - kind: topic
    name: "probation-integration-prod-hmpps-tier-events-queue"
    note: SQS queue bound in code as hmppsdomaineventsqueue
  - kind: topic
    name: "probation-case.merge.completed"
  - kind: topic
    name: "probation-case.unmerge.completed"
  - kind: topic
    name: "probation-case.deleted.gdpr"
  - kind: topic
    name: "risk-assessment.scores.determined"
    note: Only sub-types assessment.summary.produced, risk-assessment.scores.rsr.determined, predictors.tier.change trigger calculation
  - kind: topic
    name: "CONVICTION_CHANGED"
    note: Legacy offender event, mapped to conviction.changed
  - kind: datastore
    name: "PostgreSQL"
    note: Migrated with Flyway
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
  - kind: package
    name: "io.flipt:flipt-client-java"
  - kind: package
    name: "io.sentry:sentry-spring-boot-4"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /v3/crn/{crn}/tier` | Returns `TierV3Dto` (`tierScore` A–G, `calculationId`, `calculationDate`, `changeReason`, `provisional`). 404 if none. May calculate on demand. | `controller/TierV3Controller.kt` |
| http-endpoint | `POST /v3/crns/tier` | Body: JSON array of CRNs (max 20, else error); returns map CRN → tier or null | `controller/TierV3Controller.kt`, `service/TierV3Reader.kt:40` |
| http-endpoint | `GET /v3/crn/{crn}/tier/history` | `changesOnly` query param collapses consecutive identical results | `controller/TierV3Controller.kt` |
| http-endpoint | `GET /v3/crn/{crn}/tier/details` | Latest calculation including inputs and scores | `controller/TierV3Controller.kt` |
| http-endpoint | `GET /v3/crn/{crn}/tier/{calculationId}` | Specific calculation by UUID | `controller/TierV3Controller.kt` |
| http-endpoint | `GET /v3/tier-counts` | Case counts per tier | `controller/TierV3Controller.kt` |
| http-endpoint | `GET/POST /v2/...` | Same routes as V3 (`tier-counts`, `crn/{crn}/tier`, `crns/tier`, `/history`, `/details`, `/{calculationId}`) returning protect+change score (e.g. `A1`, `B2S`) | `controller/TierV2Controller.kt` |
| http-endpoint | `GET /crn/{crn}/tier...`, `GET /tier-counts` | Deprecated unversioned routes inherited from V2; `POST /crns/tier` throws `UnsupportedOperationException` | `controller/LegacyTierController.kt` |
| http-endpoint | `POST /calculations` | Optional body `Set<String>` of CRNs; runs asynchronously on a virtual thread. README mentions a `dryRun` param, but the controller does not define one | `controller/TriggerTierCalculationController.kt` |
| http-endpoint | `/health`, `/info`, `/ping`, `/swagger-ui.html` | Actuator at root path (`management.endpoints.web.base-path: /`); Swagger UI via springdoc | `src/main/resources/application.yml`, `README.md` |
| topic | `tier.calculation.complete` | SNS message, attribute `eventType`; fields `version` (3 or 2 by flag `tier-v3-events`), `detailUrl` = `{HMPPS_TIER_ENDPOINT_URL}/v{version}/crn/{crn}/tier/{calculationId}`, `additionalInformation.calculationId`, `personReference` CRN | `messaging/publisher/DomainEventPublisher.kt`, `TierCalculationDomainEvent.kt` |
| topic | `tier.calculation.changed` | Same shape; published only when `TierUpdater.updateTier` reports a change | `messaging/publisher/TierChangeDomainEvent.kt` |
| datastore | `tier_calculation`, `tier_summary` | Owned Postgres tables, see [Data model](data-model.md). Also read directly by the `export-tiers` CronJob | `jpa/entity/*`, `helm_deploy/hmpps-tier/scripts/export.py` |
| other | S3 object `tier/export.csv` | Written by the export CronJob into the bucket from secret `export-bucket` | `helm_deploy/hmpps-tier/templates/export-tiers.yaml` |

Authorisation: V2/V3/legacy reads need `HMPPS_TIER` or `PROBATION_INTEGRATION_ADMIN`; `POST /calculations` needs `ROLE_MANAGEMENT_TIER_UPDATE` or `PROBATION_INTEGRATION_ADMIN`; queue admin role is `ROLE_TIER_API_QUEUE_ADMIN`.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `tier-to-delius` (`TIER_TO_DELIUS_ENDPOINT_URL`) | `GET /tier-details/{crn}` (404 → `CrnNotFoundException`), `GET /probation-cases` (all active CRNs) | `client/DeliusApiClient.kt`, `config/RestClientConfiguration.kt` |
| service | `hmpps-assess-risks-and-needs` (`ARNS_ENDPOINT_URL`) | `GET /tier-assessment/sections/{crn}`, `GET /risks/predictors/unsafe/tier/CRN/{crn}`, `GET /assessments/crn/{crn}/sexually-motivated-offence` | `client/ArnsApiClient.kt` |
| service | `hmpps-auth` (`OAUTH_ENDPOINT_URL`) | Client-credentials token (`/oauth/token`) and `/.well-known/jwks.json` for inbound JWT validation | `src/main/resources/application.yml` |
| service | Flipt (`FLIPT_URL`) | Namespace `probation-integration`; boolean flags `tier-v3-calculation`, `tier-v3-events`. If `flipt.url` unset, all flags are treated as enabled | `config/FliptConfig.kt`, `flags/FeatureFlags.kt` |
| topic | SQS queue id `hmppsdomaineventsqueue` | Named `probation-integration-{env}-hmpps-tier-events-queue` in alert config; queue and DLQ names come from secrets `sqs-domain-events-secret`, `sqs-domain-events-dl-secret` | `messaging/consumer/DomainEventListener.kt`, `helm_deploy/values-prod.yaml` |
| topic | Domain event types | `probation-case.merge.completed`, `probation-case.unmerge.completed`, `probation-case.deleted.gdpr`, `enforcement.breach.*`, `enforcement.recall.*`, `probation-case.engagement.created`, `probation-case.registration.*`, `probation-case.requirement.*`, `probation-case.sentence.*`, `conviction.changed` (from legacy `CONVICTION_CHANGED`), `risk-assessment.scores.determined` (filtered), plus self-sent `internal.recalculate-tier`. Any other type triggers a recalculation of its CRN | `messaging/consumer/DomainEvent.kt`, `DomainEventListener.kt` |
| topic | SNS topic id `hmppscalculationcompletetopic` | ARN from secret `hmpps-domain-events-topic` | `messaging/publisher/DomainEventPublisher.kt`, `helm_deploy/hmpps-tier/values.yaml` |
| datastore | PostgreSQL | `database.endpoint/name/username/password` from secret `rds-instance-output`; Flyway migrations in `db/migration/postgres` and `db/migration/all` | `src/main/resources/application.yml` |
| other | Required config / secrets (names only) | `OAUTH_CLIENT_ID`, `OAUTH_CLIENT_SECRET` (secret `hmpps-tier`), `SENTRY_DSN`, `DATABASE_*`, `HMPPS_TIER_ENDPOINT_URL`, `ARNS_ENDPOINT_URL`, `TIER_TO_DELIUS_ENDPOINT_URL`, `FLIPT_URL`, `HMPPS_SQS_*` | `helm_deploy/hmpps-tier/values.yaml` |
| package | HMPPS starters, Flipt client, Sentry, springdoc, Hypersistence utils | See `build.gradle.kts` dependencies (Spring Boot webmvc, webclient, data-jpa, security, flyway; `io.hypersistence:hypersistence-utils-hibernate-71`; `org.postgresql:postgresql`) | `build.gradle.kts` |
