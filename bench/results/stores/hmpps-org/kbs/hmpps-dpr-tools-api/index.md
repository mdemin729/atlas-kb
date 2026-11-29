---
title: hmpps-dpr-tools-api
summary: Spring Boot/Kotlin API for saving, validating, fetching and deleting Digital Prison Reporting product definitions, stored in Redshift or in memory.
order: 0
sources:
  - README.md
  - build.gradle.kts
  - src/main/resources/application.yml
---

# hmpps-dpr-tools-api

This service belongs to the HMPPS Digital Prison Reporting (DPR) team. It is the backend for authoring tools that manage **product definitions**, the JSON documents that describe reports and dashboards. A client uploads a definition with `PUT /definitions`. The service reports every syntax or schema problem it can find as a list of issues with JSON paths. It then saves the definition and proves that its references resolve by running the report mapper from the shared DPR library. If that fails, the definition is deleted again.

The same image is deployed twice, as `hmpps-dpr-tools-api` for prisons and `hmpps-dpr-tools-api-probation` for probation. The two differ in required role and datasource flags. Definitions are stored in a Redshift table or in an in-memory map, chosen by `dpr.lib.definition.repository`.

Technologies: Kotlin 2.4, Java 21, Spring Boot (WebFlux, JPA, Security, OAuth2 resource server and client), kotlinx.serialization, Redshift JDBC, AWS SDK v2, springdoc, Gradle, Helm, GitHub Actions on MoJ Cloud Platform.

```mermaid
flowchart LR
  client["Authoring tools"] -->|"/definitions"| api["hmpps-dpr-tools-api"]
  api --> auth["hmpps-auth"]
  api --> mu["manage-users-api"]
  api --> rs[("Redshift data_product")]
  api --> lib["hmpps-digital-prison-reporting-lib"]
```

## Pages

- [Architecture](architecture.md): context, components, design decisions and directory layout.
- [Validation and save flow](flows.md): the sequence of `PUT /definitions`, issue collection and rollback.
- [Interfaces](interfaces.md): the endpoints provided and the services, datastores and packages consumed.
- [Development and deployment](development.md): build, test, configuration, container, CI/CD and Helm.
