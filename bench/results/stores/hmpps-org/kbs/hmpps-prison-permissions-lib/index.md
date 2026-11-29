---
title: hmpps-prison-permissions-lib
summary: npm library of shared HMPPS rules that decide which prisoner data a prison user may read, edit or delete, delivered as Express middleware, a service and Nunjucks helpers.
order: 0
sources:
  - README.md
  - package.json
  - src/index.ts
---

# hmpps-prison-permissions-lib

`@ministryofjustice/hmpps-prison-permissions-lib` is a Node.js/TypeScript library from the Ministry of Justice HMPPS programme. It centralises the logic for deciding whether a user may create, read, update or delete a prison resource, chiefly parts of a prisoner's profile. There is no central permissions service, so every consuming service runs the same rules to agree on access.

A decision depends on the user's DPS roles, their case loads, where the prisoner is (a prison, transferring, or released), and restricted-patient status. The library fetches the prisoner from `hmpps-prisoner-search`, computes a nested object of boolean permissions, and offers an Express guard that returns a 403 `PrisonerPermissionError` when required permissions are missing, plus `isGranted` for code and Nunjucks templates.

Technologies: TypeScript, Express types, Nunjucks integration, `@ministryofjustice/hmpps-rest-client`, Rollup (CJS + ESM), Jest, GitHub Actions publishing to npm.

```mermaid
flowchart LR
  app["Consuming HMPPS Express app"] -->|"uses"| lib["hmpps-prison-permissions-lib"]
  lib -->|"GET /prisoner/{prisonerNumber}"| ps["hmpps-prisoner-search"]
  lib -.->|"token via host AuthenticationClient"| auth["HMPPS Auth"]
  lib -.->|"trackEvent"| tel["Telemetry"]
```

## Pages

- [Architecture](architecture.md): context, module structure, design decisions and directory layout.
- [Interfaces](interfaces.md): exported package API and the services, packages and host-provided context it consumes.
- [Permissions engine](components/permissions-engine.md): how checks, base-check statuses, read-only mode and duplicate-record upgrades work.
- [Permission catalogue](permission-catalogue.md): domain groups, permission naming, roles and how to add a permission.
- [Runtime flows](flows.md): guarded request sequence, template checks and duplicate upgrades.
- [Development](development.md): build, test, CI, publishing and mocking for consumers.
