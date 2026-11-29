---
title: hmpps-offender-categorisation-api
summary: Kotlin Spring Boot API that supports the HMPPS Offender Categorisation app with security reviews, prisoner risk profiles, VIPER scores, release cancellations and subject access request data.
order: 0
sources:
  - README.md
  - build.gradle.kts
---

# hmpps-offender-categorisation-api

This is a Spring Boot (Kotlin, JVM 25) service that gives the [Offender Categorisation application](https://github.com/ministryofjustice/offender-categorisation) data access and background processing. It reads and writes the same `form-builder` PostgreSQL database as that app.

It does four things. It accepts security review submissions for categorisations. It calculates a risk profile for every prisoner nightly, and raises `risk_change` records when the profile changes materially. It imports VIPER violence scores from CSV files in S3 and serves them. It cancels in-flight categorisations when a prisoner is released, which it does by consuming an SQS domain event. It also serves subject access request (SAR) data, and has some operational report endpoints that Kubernetes CronJobs call.

Main technologies: Kotlin, Spring Boot (MVC, Security OAuth2, Data JPA, WebClient), PostgreSQL with Flyway, AWS SQS via `hmpps-sqs-spring-boot-starter`, AWS SDK for Kotlin S3, Helm on Cloud Platform, and GitHub Actions.

```mermaid
flowchart LR
  app["Offender Categorisation app"] --> api["hmpps-offender-categorisation-api"]
  sar["SAR service"] --> api
  cron["K8s CronJobs"] --> api
  sqs[["domain events SQS"]] --> api
  api --> db[("PostgreSQL form-builder")]
  api --> s3[("S3 VIPER files")]
  api --> hmpps["HMPPS APIs: prison-api, prisoner-search, alerts, incidents, adjudications, risks-and-needs, offences, probation search, prison register"]
  api --> auth["HMPPS Auth"]
```

## Pages

- [Architecture](architecture.md): context and component views, design decisions, directory layout.
- [Interfaces](interfaces.md): endpoints, queue, database, S3 and upstream API dependencies, with evidence.
- [Risk profiling, VIPER and PRS eligibility](components/risk-profiling.md): nightly risk calculation, VIPER CSV import, PRS eligibility rules.
- [Runtime flows](flows.md): release cancellation, risk poll, security review, SAR sequences.
- [Data model](data-model.md): tables, migrations and the shared database.
- [Development and deployment](development.md): build, local run, CI/CD, Helm, secrets, cron schedules.
- [Glossary](glossary.md): domain terms such as booking id, VIPER, PRS, RoSH, SAR.
