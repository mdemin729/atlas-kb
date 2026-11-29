---
title: Architecture
summary: Structure of hmpps-dpr-tools-api, a Spring Boot/Kotlin service for saving and validating Digital Prison Reporting product definitions, with context, components and design decisions.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/controller/DefinitionController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/service/DefinitionService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/data/RedshiftProductDefinitionRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/data/InMemoryProductDefinitionRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/serialization/SerialisationService.kt
---

# Architecture

`hmpps-dpr-tools-api` is a small Spring Boot (Kotlin, JVM 21) service. It lets authoring tools upload, validate, fetch and delete **product definitions**, the JSON documents that describe reports and dashboards for Digital Prison Reporting (DPR). It reuses the shared library `uk.gov.justice.service.hmpps:hmpps-digital-prison-reporting-lib` (version 18.7.2 in `build.gradle.kts`) for the definition model, the report mapper, security and caches. The service itself holds only about 17 Kotlin files.

## Context

```mermaid
flowchart LR
  author["Definition author / tooling<br/>(HTTP client with bearer JWT)"]
  subgraph svc["hmpps-dpr-tools-api"]
    api["Spring Boot WebFlux/MVC app"]
  end
  auth["HMPPS Auth<br/>(hmpps.auth.url)"]
  manage["manage-users-api<br/>(ME_CASELOADS_API_HOST)"]
  redshift[("Redshift datamart.product.data_product")]
  rsdata["Redshift Data API / Athena / STS (AWS)"]
  activities[("Activities Postgres<br/>(optional)")]
  author -->|"PUT/GET/DELETE /definitions"| api
  api -->|"JWKS, client_credentials token"| auth
  api -->|"user and caseload lookups"| manage
  api -->|"JDBC read/write definitions"| redshift
  api -->|"report mapping and validation via lib"| rsdata
  api -.->|"only when enabled"| activities
```

## Components

| Component | File | Responsibility |
|---|---|---|
| Application entry | `DigitalPrisonReportingToolsApi.kt` | Spring Boot main class. |
| `DefinitionController` | `controller/DefinitionController.kt` | REST endpoints under `/definitions`; builds an `ExecutionContext` from the request. |
| `SerialisationService` | `serialization/SerialisationService.kt` | Strict kotlinx.serialization decoding of `ProductDefinition` with recursive error collection (up to 50 `DPDIssue`s). |
| `DefinitionService` | `service/DefinitionService.kt` | Saves a definition, then tries to map every report to prove references resolve. Rolls back by deleting on failure. |
| `CrudProductDefinitionRepository` | `data/` | Interface adding save, delete and `getOriginalBody` to the library's repository. |
| `RedshiftProductDefinitionRepository` | `data/` | Redshift implementation, active when `dpr.lib.definition.repository=redshift`. |
| `InMemoryProductDefinitionRepository` | `data/` | `ConcurrentHashMap` implementation, active when `dpr.lib.definition.repository=memory`. It is `@Primary` and is the default in `application.yml`. |
| `RedshiftDataSourceConfiguration`, `ActivitiesDataSourceConfiguration` | `config/` | Build the `redshift` (`@Primary`) and `activities` `DataSource` beans. `activities` only exists when `customdatasource.activities.enabled=true`. |
| `ToolsApiExceptionHandler` | `config/` | Maps serialization, invalid-definition and not-found exceptions to 400 or 404 `ErrorResponse`. |
| Health and logging | `health/`, `config/AppInsightsConfig.kt`, `config/RequestLoggerConfig.kt` | `/health`, `/info`, Application Insights, request logging. |

See [Validation and save flow](flows.md) for how they interact.

## Design decisions

- **Validation by attempting the real mapping.** `DefinitionService.saveAndValidate` stores the definition, loads each report with `getSingleReportProductDefinition`, and runs the library's `ReportDefinitionMapper.mapReport`. A failure deletes the stored definition and throws `InvalidDefinitionException`, which becomes a 400. Consequence: a bad definition is briefly visible in the store, and an existing definition with the same id is overwritten and then deleted on failure.
- **Two-phase validation.** Syntax and shape errors are found first by `SerialisationService`, which patches each failure with a default value and decodes again. This gathers many issues in a single response. Semantic errors come from the mapping step.
- **Pluggable storage.** The repository implementation is chosen by property. The Redshift repository stores the raw JSON in a `DEFINITION` column using `json_parse` and an upsert via `MERGE`. The in-memory one keeps the parsed definition and the original body.
- **One codebase, two deployments.** The Helm charts `hmpps-dpr-tools-api` (prisons) and `hmpps-dpr-tools-api-probation` differ in `AUTHORISED_ROLES` and `HAS_PROBATION_DATASOURCES` (see [Development](development.md)).
- **Security via the HMPPS stack.** The service is an OAuth2 resource server (JWT validated against `${hmpps.auth.url}/.well-known/jwks.json`). It is also an OAuth2 client (registration `DPR_LIB_API`, `client_credentials`). Role checks come from `dpr.lib.system.role`. The exact filter chain lives in the library and was not determined from this repository.

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/uk/gov/justice/digital/hmpps/digitalprisonreportingtoolsapi/` | All application code, split by `controller`, `service`, `data`, `serialization`, `config`, `exception`, `health`. |
| `src/main/resources/` | `application.yml`, `logback-spring.xml`, `banner.txt`. |
| `src/test/kotlin/.../integration/` | `ReportDefinitionIntegrationTest`, `ValidateTest`, `IntegrationTestBase`. |
| `helm_deploy/` | Two charts plus per-environment values files. |
| `.github/workflows/` | CI/CD, which delegates to shared workflows. |
