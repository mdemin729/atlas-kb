---
title: Architecture
summary: Structure of the NOMIS mapping service - context, internal layering, package-per-domain layout, and the design decisions (WebFlux/R2DBC, one table per mapping type, role-based security).
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/NomisMappingService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/alerts/AlertsMappingResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/config/NomisMappingServiceExceptionHandler.kt
  - helm_deploy/hmpps-nomis-mapping-service/values.yaml
---

# Architecture

## Context

The service is a small, stateless REST API in front of a PostgreSQL database. Its job is to remember which NOMIS identifier corresponds to which DPS (Digital Prison Services) identifier, so that the services that synchronise or migrate data between NOMIS and the new DPS services can look the pairing up. The repository does not show who the callers are; the role names (`NOMIS_MAPPING_API__SYNCHRONISATION__RW`) indicate synchronisation/migration clients, and the README calls the service "to interact with prisoners in the NOMIS database". The callers' identities are not determined from the repository.

```mermaid
flowchart LR
  clients["Sync / migration clients<br/>(not in this repo)"]
  dpsReaders["DPS services doing lookups<br/>(locations, sentences)"]
  svc["hmpps-nomis-mapping-service<br/>(Spring Boot WebFlux, Kotlin)"]
  auth["HMPPS Auth<br/>(JWKS endpoint)"]
  db[("PostgreSQL<br/>mapping DB (RDS)")]
  ai["Application Insights"]
  clients -->|"REST /mapping/**"| svc
  dpsReaders -->|"REST /api/**"| svc
  svc -->|"fetch JWT keys"| auth
  svc -->|"R2DBC + Flyway"| db
  svc -->|"telemetry"| ai
```

## Internal structure

There is one deployable unit: a fat JAR (`Dockerfile`, Gradle plugin `uk.gov.justice.hmpps.gradle-spring-boot`). Inside, every domain follows the same vertical slice:

```mermaid
flowchart TD
  res["*MappingResource<br/>@RestController + @PreAuthorize"]
  svc["*MappingService<br/>@Transactional, suspend funs"]
  repo["*MappingRepository<br/>Spring Data R2DBC (coroutines)"]
  ent["*Mapping entity<br/>data class, Persistable"]
  dto["*MappingDto<br/>request/response + OpenAPI schema"]
  db[("table *_mapping")]
  res --> svc --> repo --> db
  res -.-> dto
  svc -.->|"toDto / fromDto"| ent
  repo -.-> ent
```

- **Resource**: annotated with Swagger `@Operation`/`@ApiResponse`, secured by `@PreAuthorize("hasRole('NOMIS_MAPPING_API__SYNCHRONISATION__RW')")` at class level (e.g. `alerts/AlertsMappingResource.kt:32`).
- **Service**: `@Transactional(readOnly = true)` class with `@Transactional` on writers (`alerts/AlertMappingService.kt:16`). Lookups throw `NotFoundException`.
- **Entity**: Kotlin `data class` implementing `Persistable<String>` with a transient `new` flag so that Spring Data issues an INSERT for caller-supplied ids (`alerts/AlertMapping.kt`).
- **Cross-cutting**: `config/NomisMappingServiceExceptionHandler.kt` maps exceptions to `ErrorResponse` (400/403/404/409/500). Duplicate mappings give 409 with `errorCode` 1409 and the `duplicate` and `existing` bodies.

## Design decisions

| Decision | Reason / evidence |
|---|---|
| Reactive stack: WebFlux + R2DBC + Kotlin coroutines; Tomcat and `spring-boot-starter-web` explicitly excluded | `build.gradle.kts` `configurations { implementation { exclude(...) } }`. |
| Flyway uses JDBC while the app uses R2DBC | Two URLs in `application.yml` (`spring.flyway.url`, `spring.r2dbc.url`); the `postgresql` JDBC driver is `runtimeOnly`. |
| One table and one entity/repository/service/resource per mapping type | See [data-model.md](data-model.md); keeps domains independent so a new synchronised domain is a copy of the pattern. |
| Two-sided lookup (by NOMIS key and by DPS id) plus `label` / `mappingType` (`MIGRATED`, `DPS_CREATED`, `NOMIS_CREATED`) | Migrations tag rows with a `label` (timestamp of the batch) so a migration's mappings can be listed, paged and counted (`AlertMappingService.getByMigrationId`). |
| Duplicates rejected with 409 rather than upserted | `DuplicateMappingException` handler; clients are expected to handle the conflict body. |
| Page size cap 20000 | `spring.data.web.pageable.max-page-size` in `application.yml`, so migration tooling can pull large pages. |
| Read-only public lookup API with narrower roles | `api/PublicApiResource.kt` under `/api` accepts `NOMIS_DPS_MAPPING__LOCATIONS__R` / `NOMIS_DPS_MAPPING__SENTENCE__R` besides the sync role. |
| Scheduled housekeeping guarded by ShedLock | `timed/ClearVisitBalanceAdjustmentEntries.kt` (several replicas run: `replicaCount: 4` in helm values). The lock provider bean is not in this repo's sources; not determined where it comes from. |

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/.../nomismappingservice/` | Root package; `NomisMappingService.kt` is the entry point (`@EnableScheduling`). |
| `alerts`, `casenotes`, `csip` (+ `attendees`, `factors`, `interviews`, `plans`, `reviews`), `csra`, `incidents`, `courtsentencing`, `staff`, `property`, `bedassignment`, `visitbalances`, `officialvisits` | Per-domain slices. |
| `contactperson`, `coreperson` (+ `addresscontact`, `aliasidentifier`, `religion`), `corporate` | Person / contact / corporate domains, including migration and "repair" resources. |
| `finance` (+ `advances`, `scheduledpayments`) | Prisoner/prison balances, transactions. |
| `movements` (`court`, `transfer`, `taps`, `personlocation`) | Temporary absences, court and transfer schedulers/movements. |
| `resource/`, `service/`, `dto/` (legacy) | Older domains: visits, rooms, activities, appointments, adjudications, hearings, punishments, incentives, locations, non-associations, sentencing adjustments. |
| `api/` | `PublicApiResource`, lookup API. |
| `config/` | Exception handler, OpenAPI, R2DBC, auditing, App Insights, pageable config. |
| `timed/` | Scheduled job. |
| `src/main/resources/db/migration/` | Flyway SQL (`V1_n__*.sql`, then date-versioned `V2026.MM.DD.n__*.sql`). |
| `helm_deploy/` | Helm chart and per-environment values. |

See [components/mapping-resources.md](components/mapping-resources.md) for the REST surface by domain.
