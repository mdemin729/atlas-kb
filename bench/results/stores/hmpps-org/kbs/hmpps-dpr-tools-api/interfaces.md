---
title: Interfaces
summary: HTTP endpoints provided by hmpps-dpr-tools-api and the auth service, Redshift, AWS, manage-users API, Postgres and libraries it consumes.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/controller/DefinitionController.kt
  - src/main/resources/application.yml
  - build.gradle.kts
  - helm_deploy/hmpps-dpr-tools-api/values.yaml
  - helm_deploy/values-dev.yaml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/data/RedshiftProductDefinitionRepository.kt
provides:
  - kind: http-endpoint
    name: "PUT /definitions"
    note: Validates and saves a product definition; returns a list of DPDIssue
  - kind: http-endpoint
    name: "DELETE /definitions/{definitionId}"
    note: Deletes a product definition
  - kind: http-endpoint
    name: "GET /definitions/original/{definitionId}"
    note: Returns the original JSON text of a definition
  - kind: service
    name: "hmpps-dpr-tools-api"
    note: Deployed prisons service; probation variant is hmpps-dpr-tools-api-probation
  - kind: service
    name: "hmpps-dpr-tools-api-probation"
    note: Probation deployment of the same image
consumes:
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-digital-prison-reporting-lib"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "com.amazon.redshift:redshift-jdbc42"
  - kind: package
    name: "org.postgresql:postgresql"
  - kind: package
    name: "software.amazon.awssdk:redshiftdata"
  - kind: package
    name: "software.amazon.awssdk:athena"
  - kind: package
    name: "software.amazon.awssdk:sts"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
  - kind: service
    name: "hmpps-auth"
    note: Token endpoint and JWKS at HMPPS_AUTH_URL
  - kind: service
    name: "manage-users-api"
    note: Host from ME_CASELOADS_API_HOST, used for user and caseload lookups via the library
  - kind: datastore
    name: "datamart.product.data_product"
    note: Redshift table holding definitions (ID, DEFINITION); database, schema and table are overridable
  - kind: datastore
    name: "dpr-redshift-development"
    note: Redshift cluster id for the Data API in dev
  - kind: datastore
    name: "activities"
    note: Optional Postgres datasource, enabled by customdatasource.activities.enabled
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `PUT /definitions` | Body is the raw definition JSON. Returns `200` or `400` with a JSON array of `DPDIssue` (`path`, `issueType`, `issueTypeDescription`, `extraHint`). Semantic failures return `400` `ErrorResponse`. Requires bearer JWT. | `controller/DefinitionController.kt:34` |
| http-endpoint | `DELETE /definitions/{definitionId}` | Deletes by id. | `controller/DefinitionController.kt:64` |
| http-endpoint | `GET /definitions/original/{definitionId}` | Original body as stored. `404` if not found (Redshift). | `controller/DefinitionController.kt:73` |
| http-endpoint | `GET /health`, `GET /info` | Actuator endpoints at base path `/`, health probes enabled. | `src/main/resources/application.yml:65` |
| http-endpoint | `GET /v3/api-docs`, Swagger UI | Provided by springdoc. | `build.gradle.kts`, `README.md` |
| service | `hmpps-dpr-tools-api` | Image `ghcr.io/ministryofjustice/hmpps-dpr-tools-api`, port 8080. Dev host `dpr-tools-api-dev.hmpps.service.justice.gov.uk`. | `helm_deploy/hmpps-dpr-tools-api/values.yaml`, `helm_deploy/values-dev.yaml` |
| service | `hmpps-dpr-tools-api-probation` | Same image, with probation roles and datasources. Dev host `dpr-tools-api-probation-dev.hmpps.service.justice.gov.uk`. | `helm_deploy/values-probation-dev.yaml`, `.github/workflows/pipeline.yml` |

The role required to call the endpoints is set by `AUTHORISED_ROLES`: `ROLE_REPORTING__PRISONS__RO` for prisons and `ROLE_REPORTING__PROBATION__RO` for probation. How the library applies it was not determined here.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `uk.gov.justice.service.hmpps:hmpps-digital-prison-reporting-lib` | Definition model, `ReportDefinitionMapper`, `ManageUsersClient`, caches, security. Version 18.7.2. | `build.gradle.kts:19` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | HMPPS Spring Boot defaults. | `build.gradle.kts:24` |
| package | `com.amazon.redshift:redshift-jdbc42`, `org.postgresql:postgresql` | JDBC drivers. | `build.gradle.kts:17` |
| package | `software.amazon.awssdk:redshiftdata`, `athena`, `sts` | AWS SDK used by the library's data access. | `build.gradle.kts:21` |
| package | `org.springdoc:springdoc-openapi-starter-webmvc-ui` | OpenAPI docs. | `build.gradle.kts:33` |
| service | `hmpps-auth` | `HMPPS_AUTH_URL`: `/oauth/token` for client credentials (registration `DPR_LIB_API`) and `/.well-known/jwks.json`. Secrets `API_CLIENT_CREDENTIALS_ID` and `API_CLIENT_CREDENTIALS_SECRET`. | `application.yml:35` |
| service | `manage-users-api` | `ME_CASELOADS_API_HOST` is used for both `dpr.lib.caseloads.host` and `dpr.lib.manage-users.host`. The dev value is `https://manage-users-api-dev.hmpps.service.justice.gov.uk`. | `application.yml:90`, `helm_deploy/values-dev.yaml` |
| datastore | `datamart.product.data_product` | Redshift via JDBC (`REDSHIFT_JDBC_URL`, `_USER`, `_PASSWORD`). Used only when `dpr.lib.definition.repository=redshift`. | `data/RedshiftProductDefinitionRepository.kt:31` |
| datastore | Redshift Data API | `REDSHIFT_DATA_SECRETARN`, `REDSHIFT_DATA_CLUSTER_ID`, `REDSHIFT_DATA_DB`, `REDSHIFT_DATA_S3_LOCATION`. Also Athena workgroup `dpr-generic-athena-workgroup`. | `application.yml:101` |
| datastore | `activities` Postgres | `ACTIVITIES_JDBC_URL`, `_USER`, `_PASSWORD`. Bean exists only when enabled; the Helm default is `false`. | `config/ActivitiesDataSourceConfiguration.kt` |

Kubernetes secrets referenced by Helm: `hmpps-dpr-tools-api`, `redshift-jdbc`, `postgres-jdbc`, `hmpps-auth`, `redshift-data`. Values are never stored in the repository. `redshift-jdbc-secret.yaml` is a template to be filled in locally.
