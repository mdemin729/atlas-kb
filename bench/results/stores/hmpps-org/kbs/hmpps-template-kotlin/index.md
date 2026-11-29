---
title: hmpps-template-kotlin
summary: GitHub template for new HMPPS Kotlin Spring Boot microservices, with HMPPS Auth JWT security, health checks, OpenAPI, Docker, Helm and a GitHub Actions pipeline.
order: 0
sources:
  - README.md
  - build.gradle.kts
---

# hmpps-template-kotlin

This is the template repository for new Kotlin services in HMPPS (Ministry of Justice). New projects are bootstrapped from it (see `hmpps-project-bootstrap` in the README) and then renamed. It builds a small runnable Spring Boot app that already has the standard HMPPS setup: OAuth2 JWT resource-server security against HMPPS Auth, a standard error response, health and info endpoints, and optional OpenAPI docs. It also has a Dockerfile, a Helm chart and a CI/CD pipeline.

The business code is a single placeholder endpoint, `GET /example/time`, which is meant to be deleted. Nearly all behaviour comes from the shared `hmpps-kotlin-spring-boot-starter` library. There is no database or messaging.

Main technologies: Kotlin, Java 25, Spring Boot (servlet MVC plus WebClient), springdoc-openapi, WireMock for tests, Gradle, Docker, Helm on MoJ Cloud Platform, GitHub Actions, Azure Application Insights.

```mermaid
flowchart LR
  client["Clients with JWT"] -->|"HTTP"| app["hmpps-template-kotlin"]
  app -->|"JWKS, health ping"| auth["HMPPS Auth"]
  app -->|"telemetry"| ai["Application Insights"]
```

## Pages

- [Architecture](architecture.md): context, components, design decisions and directory layout of the template service.
- [Interfaces](interfaces.md): endpoints provided, and HMPPS Auth, library packages and configuration consumed.
- [Development and deployment](development.md): running locally, tests, Docker image, GitHub Actions pipeline and Helm environments.
