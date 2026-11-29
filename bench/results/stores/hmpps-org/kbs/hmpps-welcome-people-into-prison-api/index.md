---
title: hmpps-welcome-people-into-prison-api
summary: Kotlin Spring Boot API that backs the Welcome People Into Prison UI (confirming prison arrivals, transfers, returns) and body scan recording, orchestrating prison-api, BASM and prisoner-search.
order: 0
sources:
  - README.md
  - build.gradle.kts
---

# hmpps-welcome-people-into-prison-api

This service supports prison staff receiving people into prison. It serves `welcome-people-into-prison-ui` with expected arrivals (taken from BASM, the Book a Secure Move service, and enriched with prisoner-search matches), and it confirms arrivals: new prisoners, recalls, new bookings, transfers, temporary-absence returns and court returns. Confirmation writes to prison-api (NOMIS) as the signed-in user and records a row in its own `confirmed_arrival` table.

A second domain, body scan, lets the UI check a prisoner's yearly body-scan count and record a scan, both implemented as personal care needs in prison-api. A DPR (Digital Prison Reporting) report over confirmed arrivals is also exposed.

Technologies: Kotlin, Spring Boot (MVC + WebClient), Spring Security OAuth2, JPA/Flyway on PostgreSQL, Gradle, Helm on Kubernetes, Application Insights.

```mermaid
flowchart LR
  ui["welcome-people-into-prison-ui"] --> api["hmpps-welcome-people-into-prison-api"]
  api --> db[("PostgreSQL")]
  api --> prison["prison-api"]
  api --> ps["prisoner-search"]
  api --> basm["BASM API"]
  api --> reg["prison-register"]
  api --> auth["HMPPS Auth"]
```

## Pages

- [Architecture](architecture.md): context, packages, design decisions (token pass-through, per-endpoint roles), directory map.
- [Interfaces](interfaces.md): endpoints provided, upstream services, database and secrets consumed.
- [Runtime flows](flows.md): listing arrivals, confirming an arrival, recording a body scan.
- [Data model](data-model.md): the `confirmed_arrival` table, migrations and DPR report.
- [Development and deployment](development.md): build, run, test, CI/CD and Helm deployment.
