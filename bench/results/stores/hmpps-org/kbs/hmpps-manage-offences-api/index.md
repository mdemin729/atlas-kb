---
title: hmpps-manage-offences-api
summary: Spring Boot/Kotlin API that holds HMPPS offence and schedule reference data loaded from SDRS, serves it over REST, syncs it to NOMIS via prison-api and publishes offence-changed events.
order: 0
sources:
  - README.md
  - build.gradle.kts
  - src/main/resources/application.yml
---

# hmpps-manage-offences-api

This service is the HMPPS reference store for criminal offences. It periodically loads offences from the HMCTS Standing Data Reference Service (SDRS) into PostgreSQL, enriches them with Home Office codes read from an Analytical Platform S3 bucket, and exposes lookups and classification lists (PCSC, SDS early-release exclusions, TORERA/Schedule 19ZA, progression model exclusions) to other HMPPS services.

It also keeps NOMIS in step: changes are pushed to NOMIS through prison-api, and an `manage-offences.offence.changed` domain event is published to the HMPPS domain-events SNS topic. Administrators can maintain schedules, toggle background jobs and reactivate offences through role-protected endpoints.

Technologies: Kotlin, Spring Boot (Web, WebFlux client, Security OAuth2 resource server, Data JPA), PostgreSQL with Flyway, ShedLock, hmpps-sqs and spring-cloud-aws S3, springdoc OpenAPI, Helm on Cloud Platform, GitHub Actions.

```mermaid
flowchart LR
  clients["HMPPS services"] -->|"REST"| api["hmpps-manage-offences-api"]
  api --> sdrs["SDRS"]
  api --> prison["prison-api"]
  api --> s3["S3 mojap-manage-offences"]
  api --> sns["domain events SNS"]
  api --> db[("PostgreSQL")]
```

## Pages

- [Architecture](architecture.md): context, components, design decisions and directory layout.
- [Interfaces](interfaces.md): REST endpoints, events, jobs provided; SDRS, prison-api, auth, S3, DB consumed.
- [Data synchronisation jobs](components/data-sync.md): SDRS load, NOMIS sync, Home Office code load, event outbox, feature toggles.
- [Schedules and offence classification](components/schedules.md): schedules, parts, DRAFT/LIVE visibility, PCSC and SDS lists.
- [Data model](data-model.md): entities, relationships and Flyway migrations.
- [Development and deployment](development.md): build, test, run locally, configuration, CI/CD.
