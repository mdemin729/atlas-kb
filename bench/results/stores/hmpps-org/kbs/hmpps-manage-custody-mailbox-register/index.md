---
title: hmpps-manage-custody-mailbox-register
summary: Express/Nunjucks admin web UI for managing HMPPS functional mailbox email addresses (LDU, OMU, probation teams), backed by the mailbox register API.
order: 0
sources:
  - README.md
  - package.json
  - server/app.ts
---
# hmpps-manage-custody-mailbox-register

This is the web front end for the HMPPS centralised functional mailbox registry: a source of truth for the email addresses of probation and prison functional mailboxes that services across HMPPS can use. The UI lets signed-in staff view and, for admins, create, edit and delete three record types: Local Delivery Unit (LDU) mailboxes, Offender Management Unit (OMU) mailboxes and probation teams.

It stores no data itself. All records are read and written through a separate mailbox register REST API, using a per-user token from HMPPS Auth. Sign-in is OAuth2 against HMPPS Auth, with role-based access (`ROLE_MOIC_ADMIN`, `ROLE_NOMIS_BATCHLOAD`, `ROLE_PRISON`, `ROLE_PROBATION`).

Technologies: Node 24, TypeScript, Express 5, Nunjucks, GOV.UK Frontend, passport-oauth2, Redis (sessions in deployed environments), esbuild, Jest, Cypress with wiremock, Docker, Helm on MoJ Cloud Platform.

```mermaid
flowchart LR
  user["Staff browser"] --> ui["mailbox register UI"]
  ui --> auth["HMPPS Auth"]
  ui --> tv["Token Verification API"]
  ui --> api["Mailbox Register API"]
  ui --> redis["Redis"]
```

## Pages

- [Architecture](architecture.md): context, module structure, design decisions and directory layout.
- [Interfaces](interfaces.md): routes served and the services, API endpoints, datastores and packages consumed.
- [Mailbox management](components/mailbox-management.md): LDU, OMU and probation team CRUD routes, roles, validation and API calls.
- [Authentication and authorisation](components/auth-and-access.md): OAuth2 sign-in, token verification, roles, sessions, health checks, audit.
- [Development, testing and deployment](development.md): setup, commands, configuration, CI pipeline, Helm and Docker.
