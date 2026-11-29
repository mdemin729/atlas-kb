---
title: hmpps-manage-custody-mailbox-register-api
summary: Kotlin/Spring Boot REST API that is the HMPPS source of truth for functional mailbox email addresses of probation delivery units, prison offender management units and probation teams.
order: 0
sources:
  - README.md
  - build.gradle.kts
---

# hmpps-manage-custody-mailbox-register-api

A centralised functional mailbox registry for HMPPS (probation and prisons). Other HMPPS services look up the email address for a local delivery unit (LDU), a prison offender management unit (OMU, by prison code and role `CVL`/`HDC`) or a probation team. Owned by the HMPPS Elephants Team (`application.yml`).

It is a single Spring Boot service (Kotlin, JVM 25) backed by PostgreSQL with Flyway migrations. Access is by HMPPS Auth JWT: an admin role can write, a read-only role can list and get. All write operations are recorded in an audit table.

```mermaid
flowchart LR
    clients["HMPPS services and admins"] -->|"REST + JWT"| api["mailbox register API"]
    api -->|"JWKS"| auth["HMPPS Auth"]
    api --> db[("PostgreSQL")]
```

## Pages

- [Architecture](architecture.md): context, modules, design decisions, directory layout.
- [Interfaces](interfaces.md): REST endpoints provided; HMPPS Auth, PostgreSQL and libraries consumed.
- [Mailbox modules](components/mailboxes.md): LDU, OMU and probation team behaviour, validation and filters.
- [Audit logging](components/audit.md): how changes are recorded in `audit_log_entries`.
- [Data model](data-model.md): tables, relations and Flyway migrations.
- [Development and deployment](development.md): build, run, test, CI/CD, configuration, Helm.
