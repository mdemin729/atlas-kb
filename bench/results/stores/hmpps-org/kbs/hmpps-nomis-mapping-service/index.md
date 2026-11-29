---
title: HMPPS NOMIS Mapping Service
summary: Spring Boot/Kotlin REST service that stores and serves NOMIS-to-DPS identifier mappings in PostgreSQL for HMPPS prisoner data synchronisation and migration.
order: 0
sources:
  - README.md
  - build.gradle.kts
  - src/main/resources/application.yml
  - helm_deploy/hmpps-nomis-mapping-service/values.yaml
---

# HMPPS NOMIS Mapping Service

`hmpps-nomis-mapping-service` is a self-contained service owned by the Ministry of Justice (HMPPS) that records which NOMIS identifier corresponds to which identifier in the newer DPS services. When prisoner data (alerts, case notes, visits, CSIP, sentencing, movements, finance, contact and core-person data and many more) is migrated or kept in sync between NOMIS and DPS, the synchronising services create and look up these mappings through its REST API.

It is a Kotlin, Spring Boot WebFlux application with coroutines, backed by PostgreSQL through R2DBC, with Flyway migrations (about 165 scripts, one table per mapping type). Callers authenticate with JWTs issued by HMPPS Auth and are authorised by roles, chiefly `NOMIS_MAPPING_API__SYNCHRONISATION__RW`. A small read-only `/api` surface serves DPS services that need location and sentence lookups. The service does not publish or consume events.

```mermaid
flowchart LR
  sync["Sync and migration clients"] -->|"REST /mapping/**"| svc["hmpps-nomis-mapping-service"]
  dps["DPS services"] -->|"REST /api/**"| svc
  svc -->|"JWKS"| auth["HMPPS Auth"]
  svc -->|"R2DBC / Flyway"| db[("PostgreSQL")]
```

## Pages

- [Architecture](architecture.md): context, layering, design decisions and directory layout.
- [Interfaces](interfaces.md): provided REST endpoints, database, scheduled job, and what the service consumes.
- [Mapping REST resources by domain](components/mapping-resources.md): base paths per domain, roles, endpoint conventions, public lookup API.
- [Data model](data-model.md): mapping tables, common shape, Flyway migration naming.
- [Runtime flows](flows.md): create with duplicate handling, per-prisoner replace, public lookup, scheduled cleanup.
- [Development and deployment](development.md): build, local run, configuration, CI pipeline, Helm deployment.
- [Glossary](glossary.md): NOMIS, DPS, label, mapping type, TAP, CSIP and other terms.
