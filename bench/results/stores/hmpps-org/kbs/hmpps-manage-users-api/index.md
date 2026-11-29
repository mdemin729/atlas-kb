---
title: hmpps-manage-users-api
summary: Kotlin/Spring Boot API that brings together HMPPS user, role, group and caseload management across HMPPS Auth, external-users, NOMIS and Delius, plus SQS-driven bulk role assignment.
order: 0
sources:
  - README.md
  - AGENTS.md
  - doc/architecture/decisions/0002-spilt-auth-and-prison-api.md
  - build.gradle.kts
  - helm_deploy/hmpps-manage-users-api/values.yaml
---

# hmpps-manage-users-api

`hmpps-manage-users-api` is the backend for the [hmpps-manage-users](https://github.com/ministryofjustice/hmpps-manage-users) admin UI of His Majesty's Prison and Probation Service. It provides one JSON API for finding and managing staff user accounts, wherever the account lives: external users in `hmpps-external-users-api`, prison (DPS/NOMIS) users in `nomis-user-roles-api`, probation users in Delius (`hmpps-auth-and-delius`), and Azure AD users known to HMPPS Auth. Other HMPPS services also use it for lookups such as `GET /users/{username}`, `/users/{username}/email`, `/users/search` and `/users/has-role`.

It was created (ADR 0002) so that HMPPS Auth and the UI no longer depend on the NOMIS database or `prison-api`. This API does the orchestration. For example, creating a DPS role writes to both NOMIS and external-users, and creating a DPS user creates the NOMIS account and then sends an initial-password email through GOV.UK Notify using a token from HMPPS Auth.

It keeps almost no data of its own. The exception is **bulk role jobs**: a CSV of usernames plus role codes is saved to PostgreSQL and fanned out over two SQS queues. Each assignment is sent to NOMIS at a throttled rate, recorded on the HMPPS audit queue and recovered by a scheduled reconciler.

**Technologies:** Kotlin 2.4, Java 25, Spring Boot (MVC, Security OAuth2 resource server/client, WebFlux `WebClient`, Data JPA, Flyway), PostgreSQL, AWS SQS via `hmpps-sqs-spring-boot-starter`, GOV.UK Notify, springdoc OpenAPI, Application Insights. It is deployed with Helm (`generic-service`) to the MoJ Cloud Platform. Image: `ghcr.io/ministryofjustice/hmpps-manage-users-api`.

```mermaid
flowchart LR
  ui["hmpps-manage-users UI<br/>and other HMPPS services"] -->|"REST + JWT"| api["hmpps-manage-users-api"]
  api --> auth["HMPPS Auth"]
  api --> ext["hmpps-external-users-api"]
  api --> nomis["nomis-user-roles-api"]
  api --> delius["hmpps-auth-and-delius"]
  api --> notify["GOV.UK Notify"]
  api --> pg[("PostgreSQL<br/>bulk jobs")]
  api <--> sqs[["SQS bulk queues<br/>+ audit queue"]]
```

## Pages

- [Architecture](architecture.md): C4-style view of hmpps-manage-users-api - its callers, the four upstream identity systems, the layered per-source code structure, and the design decisions behind them.
- [Interfaces](interfaces.md): Every REST endpoint hmpps-manage-users-api exposes (with required roles), plus the upstream APIs, queues, database, packages and secrets it depends on.
- [Upstream adapters and WebClient configuration](components/upstream-adapters.md): How outbound calls to HMPPS Auth, external-users, nomis-user-roles-api and Delius are built - service vs user vs system tokens, timeouts, retries, warm-up, error pass-through and the username guards.
- [User and role orchestration services](components/user-and-role-orchestration.md): The service layer - cross-source user lookup and the fallback order, role writes to both NOMIS and external-users, DPS and external user lifecycle, and the email checks.
- [Bulk role jobs](components/bulk-role-jobs.md): How CSV bulk role-assignment jobs for NOMIS users run - two SQS queues, the item state machine with compare-and-set updates, rate limiting, audit events and the scheduled reconciler.
- [Runtime flows](flows.md): Sequence diagrams for cross-source user lookup, creating a DPS user, creating a DPS role in two systems, and a bulk role job end to end.
- [Data model](data-model.md): The bulk_user_job and bulk_user_job_item Postgres tables, Flyway migrations, JPA entities, status enums and key queries, plus the main pass-through DTOs.
- [Development, testing and deployment](development.md): Build and test (Gradle, Java 25, localstack, WireMock), local docker-compose stacks, CI/CD pipeline and Helm deployment to dev, stage, preprod and prod.
- [Glossary](glossary.md): HMPPS and project terms - auth sources, DPS/NOMIS/Delius, admin types, caseloads, CRS groups, allowlist, bulk job statuses.
