---
title: hmpps-prison-users-api
summary: Kotlin Spring Boot REST API from HMPPS that stores prison system (NOMIS) users, accounts, roles and caseloads in PostgreSQL and publishes prison-users.* domain events.
order: 0
sources:
  - README.md
  - build.gradle.kts
  - async-api.yml
---

# hmpps-prison-users-api

This service manages prison system users — staff, their login accounts, roles and caseloads. It is the new home for data historically held in NOMIS. A NOMIS sync client pushes users in through `/sync/user/{legacyStaffId}` and checks them with `/reconciliation/user/{legacyStaffId}`, while other HMPPS applications read user details and perform account actions (unlock, change name or email, record sign-in).

Every successful account action publishes a domain event (`prison-users.user.account.unlocked`, `.name.updated`, `.email.updated`, `.logon.date.recorded`) to the shared HMPPS SNS topic. Writes are serialised per person with a database lock, and all changes are audited with Hibernate Envers; inactive users are purged after seven years.

Technologies: Kotlin, Spring Boot (MVC with WebFlux client), Spring Data JPA, Hibernate Envers, Flyway, PostgreSQL (H2 locally), ShedLock, `hmpps-sqs-spring-boot-starter`, OAuth2 resource server (HMPPS Auth), Helm on Cloud Platform, GitHub Actions.

```mermaid
flowchart LR
  clients["NOMIS sync client and HMPPS apps"] -->|"REST + JWT"| api["hmpps-prison-users-api"]
  api -->|"JWKS"| auth["HMPPS Auth"]
  api --> db[("PostgreSQL")]
  api -->|"domain events"| sns["SNS domainevents"]
```

## Pages

- [Architecture](architecture.md) — context, layers, design decisions (locking, audit, best-effort events) and directory map.
- [Interfaces](interfaces.md) — all endpoints with required roles, published events, and consumed services, secrets and libraries.
- [Data model](data-model.md) — tables, audit tables, migrations and the 7-year cleanup job.
- [Sync, reconciliation and locking](components/sync-and-locking.md) — NOMIS full-state sync algorithm, reconciliation and the `sync_lock` mechanism.
- [User management and domain events](components/user-management-and-events.md) — unlock/rename/email/sign-in actions and their SNS events.
- [Development and deployment](development.md) — local run, tests, configuration, CI/CD and Helm.
- [Glossary](glossary.md) — NOMIS, legacyStaffId, caseload types and other domain terms.
