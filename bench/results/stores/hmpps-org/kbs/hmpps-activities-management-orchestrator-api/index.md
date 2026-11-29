---
title: HMPPS Activities Management Orchestrator API
summary: Kotlin/Spring Boot backend for the Activities Management UI that aggregates Activities Management API, Prisoner Search API and Prison API data behind a small REST API.
order: 0
sources:
  - README.md
  - build.gradle.kts
---

# HMPPS Activities Management Orchestrator API

`hmpps-activities-management-orchestrator-api` is the backend for the Activities Management UI (`hmpps-activities-management`). It fetches data from the Activities Management API (`hmpps-activities-management-api`) and combines it with prisoner and prison data from other HMPPS services.

Its main feature is the event review endpoint, which returns events flagging changes of circumstances that affect prisoners' activity allocations. It adds prisoner names and cell locations from Prisoner Search API and, for some event types, the prison name from Prison API. It also exposes prisoner lookup by name or number and prison name lookup. The service is stateless and has no database.

Technologies: Kotlin 2.4, JDK 25, Spring Boot with the HMPPS Kotlin starter (3.1.0), coroutines with `WebClient`, OAuth2 (JWT resource server and `client_credentials` client), springdoc OpenAPI, Gradle, Docker, Helm, GitHub Actions, Application Insights.

```mermaid
flowchart LR
  ui["Activities Management UI"] --> orch["orchestrator-api"]
  orch --> act["Activities Management API"]
  orch --> ps["Prisoner Search API"]
  orch --> pr["Prison API"]
  orch --> auth["HMPPS Auth"]
```

## Pages

- [Architecture](architecture.md): context, components, design decisions and directory layout.
- [Interfaces](interfaces.md): endpoints provided and upstream services, endpoints and configuration consumed.
- [Event review aggregation](components/event-review.md): how events are fetched and enriched with prisoner and prison data.
- [Upstream clients, auth and retries](components/upstream-clients.md): WebClient setup, OAuth registrations, timeouts, retries, health and error mapping.
- [Development, build and deployment](development.md): build, run, test, CI pipeline, Helm and configuration.
