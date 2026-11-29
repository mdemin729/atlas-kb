---
title: hmpps-staff-lookup-service
summary: Kotlin/Spring WebFlux API that lets HMPPS services search staff by partial e-mail, using a Postgres copy refreshed hourly from Microsoft Graph.
order: 0
sources:
  - README.md
  - build.gradle.kts
---

# hmpps-staff-lookup-service

This is the HMPPS (Ministry of Justice) staff lookup API. Its one public endpoint, `GET /staff/search?email=`, returns up to 20 staff (first name, last name, e-mail, job title) whose e-mail contains the given text.

Staff data is not authored here. A Kubernetes CronJob calls an internal `POST /admin/refresh-staffs` endpoint, which pages through Microsoft Graph `/v1.0/users`, loads `@justice.gov.uk` users into a staging table in PostgreSQL, atomically swaps it in, and warms the index.

Technologies: Kotlin 2.3, Java 21, Spring Boot WebFlux with coroutines, R2DBC + Flyway on PostgreSQL (`pg_trgm`), OAuth2 resource server (HMPPS Auth JWTs), Azure Application Insights, Helm on Cloud Platform.

```mermaid
flowchart LR
  consumers["HMPPS services"] -->|"GET /staff/search"| svc["hmpps-staff-lookup-service"]
  cron["refresh-cronjob"] -->|"POST /admin/refresh-staffs"| svc
  svc --> msGraph["Microsoft Graph"]
  svc --> pg[("PostgreSQL")]
```

## Pages

- [Architecture](architecture.md): context, components, design decisions, directory map.
- [Interfaces](interfaces.md): endpoints provided; Graph, HMPPS Auth, Postgres and configuration consumed.
- [Runtime flows](flows.md): search request and scheduled re-index sequences.
- [Data model](data-model.md): tables, trigram index, migrations, table swap.
- [Development and deployment](development.md): build, test, CI/CD, Helm environments.
