---
title: HMPPS Manage Prison Visits Orchestration
summary: Spring Boot/Kotlin orchestration API that sits between the prison visits front ends and HMPPS backend APIs (visit-scheduler, prison-api, registries) and relays SQS domain events to visit-scheduler.
order: 0
sources:
  - README.md
  - build.gradle.kts
  - src/main/resources/application.yml
---
# HMPPS Manage Prison Visits Orchestration

This is the orchestration layer of the HMPPS "Visit Someone in Prison" system. Visits front ends (the staff UI `book-a-prison-visit-staff-ui`, and public-booker clients) call it instead of talking to many backends. It composes responses from `visit-scheduler`, `prison-api`, `prisoner-search`, the prisoner contact registry, the prison visit booker registry, visit allocation, alerts, incentives, manage-users and gov.uk bank holidays.

It also consumes SQS queues: HMPPS domain events (prisoner released/received/merged, alerts, non-associations, restrictions, incentives, court video appointments), which it validates and forwards to `visit-scheduler` so affected visits can be flagged, and external-system visit write events.

It owns no database. Technologies: Kotlin on JDK 25, Spring Boot with WebClient, OAuth2 resource server and client-credentials, `hmpps-sqs-spring-boot-starter`, springdoc, Helm on Kubernetes, GitHub Actions.

```mermaid
flowchart LR
  ui["Visits UIs"] --> orch["Orchestration API"]
  orch --> vs["visit-scheduler"]
  orch --> apis["Other HMPPS APIs"]
  sqs["SQS queues"] --> orch
```

## Pages

- [Architecture](architecture.md): Context, layers, design decisions and directory layout.
- [Interfaces](interfaces.md): REST endpoints provided and upstream services, queues and config consumed.
- [Event processing](components/event-processing.md): SQS listeners, notifier beans and handled event types.
- [Runtime flows](flows.md): Booking, prisoner-released event and external visit write sequences.
- [Development and deployment](development.md): Build, run, configuration, CI/CD and Helm.
