---
title: hmpps-book-a-video-link-api
summary: Kotlin/Spring Boot REST API that lets court and probation users book and manage video link hearings and meetings with prisoners, publishing and consuming HMPPS domain events.
order: 0
sources:
  - README.md
  - build.gradle.kts
---

# hmpps-book-a-video-link-api

The back end of the HMPPS "Book a Video Link" service. Court and probation users, through a separate front end, create, amend, cancel and search video link bookings with people in prison. Prison staff manage rooms and schedules, and the API checks room availability and suggests alternatives.

It stores bookings in PostgreSQL, mirrors appointments into the Activities & Appointments API, sends GOV.UK Notify emails, publishes `book-a-video-link.*` domain events to SNS and consumes prisoner release, merge and appointment events from an SQS queue. Scheduled work (reminders, room reactivation) runs through Kubernetes CronJobs calling an internal job endpoint.

Technologies: Kotlin, Spring Boot (MVC server, WebClient), Spring Data JPA, Flyway, PostgreSQL, hmpps-sqs (AWS SNS/SQS), GOV.UK Notify, OAuth2/JWT with HMPPS Auth, Helm on Cloud Platform, GitHub Actions.

```mermaid
flowchart LR
  ui["Book a Video Link UI"] --> api["hmpps-book-a-video-link-api"]
  api --> db[("PostgreSQL")]
  api --> aa["Activities and Appointments API"]
  api --> others["Locations, Prisoner Search, Manage Users, Official Visits APIs"]
  api --> notify["GOV.UK Notify"]
  api <-->|"domain events"| bus["SNS domainevents / SQS bvls"]
  api --> auth["HMPPS Auth"]
```

## Pages

- [Architecture](architecture.md): context, container and component view, design decisions, directory layout.
- [Interfaces](interfaces.md): REST endpoints, events published and consumed, downstream services, configuration names.
- [Domain events](components/events.md): SNS publishing, SQS listener, handlers and external appointment sync.
- [Availability and scheduling](components/availability.md): how free rooms and alternative times are found.
- [Data model](data-model.md): entities, ER diagram and Flyway migrations.
- [Runtime flows](flows.md): booking creation, release handling and CronJob-triggered jobs.
- [Development](development.md): build, run, test, CI/CD and Helm deployment.
- [Glossary](glossary.md): domain terms and project names.
