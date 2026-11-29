---
title: HMPPS Health and Medication API
summary: Kotlin Spring Boot service that owns diet, allergy and catering data for people in prison, proxies smoker status to Prison API, and publishes dietary-update domain events.
order: 0
sources:
  - README.md
  - build.gradle.kts
---
# HMPPS Health and Medication API

`hmpps-health-and-medication-api` is a Ministry of Justice HMPPS service that owns health and medication data about a person in prison, keyed by prisoner number. Today that means food allergies, medical and personalised dietary requirements and catering instructions, each with who/when/where-last-changed metadata and a full change history.

It exposes a role-protected REST API (per-prisoner read/update, bulk per-prison lists with filters, reference data) and supports the HMPPS Subject Access Request framework. Smoker status is written through to Prison API (NOMIS) rather than stored. The service keeps a local copy of each prisoner's location, refreshed from domain events, to filter and sort prison-wide lists, and publishes `prison-offender-events.prisoner.dietary.information.updated` when diet data changes.

Technologies: Kotlin, Spring Boot, JPA/Hibernate, Flyway, PostgreSQL, WebClient with OAuth2 client credentials, AWS SQS/SNS via `hmpps-sqs-spring-boot-starter`, Sentry, Helm on Cloud Platform, GitHub Actions.

```mermaid
flowchart LR
  consumers["HMPPS clients and SAR service"] --> api["health-and-medication-api"]
  api --> db[("PostgreSQL")]
  api --> auth["HMPPS Auth"]
  api --> ps["Prisoner Search"]
  api --> pa["Prison API"]
  q["domain events SQS queue"] --> api
  api --> t["domain events SNS topic"]
```

## Pages

- [Architecture](architecture.md): context and component view, design decisions, directory layout.
- [Interfaces](interfaces.md): endpoints, events, datastore and downstream services provided and consumed.
- [Runtime flows](flows.md): diet update, smoker status, event-driven location refresh, merges, subject access requests.
- [Data model](data-model.md): entities, tables, history and soft-delete behaviour, migrations.
- [Development and deployment](development.md): build, test, run, CI pipeline and Helm environments.
