---
title: hmpps-subject-access-request-api
summary: Spring Boot/Kotlin REST API that stores Subject Access Request state, arbitrates work for the SAR worker, and manages the registry of services and report templates for HMPPS.
order: 0
sources:
  - README.md
  - AGENTS.md
  - build.gradle.kts
  - src/main/resources/application.yml
---

# hmpps-subject-access-request-api

This service is the orchestration and state layer for HMPPS Subject Access Requests (SARs). A SAR asks for all personal data held about a prisoner or probation subject. The API records each request (who, which subject, which services, which dates) and tracks it through `Pending`, `Completed`, `Errored` and `Cancelled`. The [SAR UI](https://github.com/ministryofjustice/hmpps-subject-access-request-ui) creates and tracks requests through it, and the [SAR worker](https://github.com/ministryofjustice/hmpps-subject-access-request-worker) claims and completes them. Neither of those is in this repository.

It also owns the registry of downstream product services (`service_configuration`) and the versions of the Mustache templates they use. It monitors template drift and service health, proxies finished report downloads from the Document API, caches prison, location and user names, archives and purges old requests, and raises Slack, Sentry, Notify and Application Insights alerts for backlog, overdue, timed-out and unhealthy-template conditions.

Main technologies: Kotlin on Java 25, Spring Boot with Spring Security OAuth2 (HMPPS Auth), Spring Data JPA, Flyway, PostgreSQL (H2 in tests), WebClient, ShedLock, Slack and GOV.UK Notify clients, Helm on Kubernetes, GitHub Actions.

```mermaid
flowchart LR
  ui["SAR UI"] --> api["hmpps-subject-access-request-api"]
  worker["SAR worker"] --> api
  api --> db[("PostgreSQL")]
  api --> auth["HMPPS Auth"]
  api --> docs["Document API"]
  api --> svcs["Registered product services"]
  api --> ref["Reference-data APIs"]
  api --> alerts["Slack / Notify / Sentry / App Insights"]
```

## Pages

- [Architecture](architecture.md): context, module structure, design decisions and directory layout.
- [Interfaces](interfaces.md): provided HTTP endpoints, jobs and datastore, and consumed services, libraries and configuration names.
- [Data model](data-model.md): PostgreSQL tables, ER diagram, SAR status lifecycle, migrations.
- [Flows](flows.md): create/claim/complete, report download, timeout and alerts, template registration and health, archiving.
- [Scheduled jobs and alerts](components/scheduled-jobs-and-alerts.md): every `@Scheduled` job with cadence, locking and alert channels.
- [Template versions and service registry](components/template-versions-and-services.md): service configuration, template hashing, health checks, aggregated health endpoint.
- [Development](development.md): build, test, run locally, configuration, CI/CD and Helm deployment.
- [Glossary](glossary.md): SAR domain terms and project-specific names.
