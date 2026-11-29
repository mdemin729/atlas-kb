---
title: hmpps-audit-api
summary: Kotlin/Spring Boot service that consumes HMPPS audit events from SQS, stores them in Postgres (optionally as Parquet in S3 for Athena), and serves role-protected search APIs.
order: 0
sources:
  - README.md
  - AGENTS.md
  - build.gradle.kts
  - src/main/resources/application.yml
  - helm_deploy/hmpps-audit-api/values.yaml
---

# hmpps-audit-api

`hmpps-audit-api` is the central audit service for HM Prison and Probation Service (HMPPS) digital services. Other services do not call it synchronously to record an audit. They drop an `AuditEvent` JSON message (`what`, `when`, `who`, `subjectId`/`subjectType`, `service`, `details`, …) onto an SQS queue. The service consumes these messages and stores each one in PostgreSQL. Optionally, it also writes each one as a Parquet file to S3 and registers an Athena partition.

Events fall into three streams: **staff**, **prisoner** and **person on probation**. Each stream has its own queue, database schema, REST prefix and role. A fourth queue carries user-creation events that build a small user-identity table set. Callers with the right roles can page through events stored in Postgres, or run asynchronous Athena queries over the S3 archive. Athena results are scoped to the services named in the caller's `ROLE_QUERY_AUDIT__*` roles. Every read is itself audited.

A newer, feature-flagged **daily consolidation** job (enabled in dev only) writes one Parquet file per day per stream from Postgres to S3. The service is deployed with Helm to the MoJ Cloud Platform (dev, preprod, prod). A CronJob retries dead-lettered messages every 10 minutes.

**Main technologies:** Kotlin on JDK 25, Spring Boot (web MVC, Security / OAuth2 resource server, Data JPA, Flyway), `hmpps-kotlin-spring-boot-starter`, `hmpps-sqs-spring-boot-starter`, AWS SDK v2 (S3, Athena), Apache Parquet/Avro, PostgreSQL (H2 for tests), Application Insights, Gradle, Helm, GitHub Actions.

## Context

```mermaid
flowchart LR
  producers["HMPPS services"] -->|"AuditEvent JSON"| sqs["SQS audit queues<br/>staff, prisoner, pop, users"]
  sqs --> api["hmpps-audit-api"]
  clients["Authorised clients"] -->|"REST + JWT"| api
  api -->|"JWKS"| auth["hmpps-auth"]
  api --> pg[("PostgreSQL<br/>staff / prisoner / person_on_probation")]
  api --> s3[("S3 Parquet archive")]
  api --> athena["Athena / Glue"]
  athena --> s3
  api --> ai["Application Insights"]
```

## Pages

- [Architecture](architecture.md): C4-style view of hmpps-audit-api, covering context, containers and components, the three audit streams, key design decisions, and how the package layout maps to them.
- [Interfaces](interfaces.md): everything crossing the hmpps-audit-api boundary, including REST endpoints and roles, the SQS queues consumed, the Postgres/S3/Athena stores, hmpps-auth, packages and required configuration.
- [Event ingestion](components/ingestion.md): how AuditEvent and CREATE_USER messages are consumed from SQS, normalised, persisted per audit type, optionally archived to S3, and reported to Application Insights.
- [Query API](components/query-api.md): the REST controllers for searching audit events, covering paged Postgres search, asynchronous Athena queries, roles and scopes, validation rules, self-auditing and error responses.
- [S3 and Athena archive](components/athena-archive.md): how audit events become Parquet files in S3, how Glue partitions are added or repaired, how Athena queries are built safely and paged, and the configuration each type uses.
- [Daily consolidation](components/consolidation.md): the feature-flagged job that streams one UTC day of audit events from Postgres into a single Parquet file in S3, its single-slot executor, and the dev-only test harness.
- [Data model](data-model.md): the Postgres schemas staff, prisoner and person_on_probation, the audit_event and user-identity tables, JPA entity mapping, indexes, and the Flyway migration layout for H2 and PostgreSQL.
- [Runtime flows](flows.md): sequence diagrams for ingesting an audit event from SQS, paged search with self-audit, the asynchronous Athena query lifecycle, DLQ housekeeping, and the post-deploy environment test.
- [Development, CI and deployment](development.md): how to build, run locally with LocalStack, test, and deploy, covering Spring profiles, docker-compose, Gradle tasks, the GitHub Actions pipeline and Helm values per environment.
- [Glossary](glossary.md): domain terms and project-specific names, including HMPPS, the audit event types, PoP, roles, queue ids, self-audit, consolidation, partitions and profiles.
