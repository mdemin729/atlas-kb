---
title: hmpps-user-preferences
summary: Kotlin Spring Boot REST API that stores and returns per-user preference lists for HMPPS services, backed by PostgreSQL and secured with HMPPS Auth JWTs.
order: 0
sources:
  - README.md
---
# hmpps-user-preferences

An API to store and retrieve preferences of HMPPS users (users authenticated by HMPPS Auth). A preference is a named list of string values, such as a probation court user's default courts or a display setting. The README states preferences must not be security permissions, service business configuration or personal/sensitive data.

The service is a small Spring Boot (Kotlin, Java 25) app with JPA/Flyway on PostgreSQL, OAuth2 resource-server security, and Application Insights telemetry. It is deployed to Cloud Platform via Helm. A Pact provider test verifies the contract with the "Prepare a Case" consumer.

```mermaid
flowchart LR
  clients["HMPPS services"] -->|"REST + JWT"| api["hmpps-user-preferences"]
  api --> db[("PostgreSQL")]
  api -->|"JWT validation"| auth["HMPPS Auth"]
  api --> ai["Application Insights"]
```

## Pages

- [Architecture](architecture.md): context, components, design decisions, directory layout.
- [Interfaces](interfaces.md): endpoints provided and services/datastores consumed.
- [Development and deployment](development.md): data model, local running, tests, CI/CD, Helm.
