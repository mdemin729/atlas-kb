---
title: DPS front-end platform
summary: The Digital Prison Services landing web app plus the shared header/footer service and the npm libraries (DPS components client, prison permissions) that HMPPS prison staff UIs are built with.
order: 0
sources:
  - hmpps-digital-prison-services/index.md
  - hmpps-micro-frontend-components/index.md
  - hmpps-connect-dps-components/index.md
  - hmpps-prison-permissions-lib/index.md
---

# DPS front-end platform

The DPS front-end platform is the landing service of Digital Prison Services (homepage, prisoner search, caseload switching, diet report) together with the shared pieces DPS user interfaces are built from: a service that renders the common header and footer, a client library that injects them, and a library of prisoner-data permission rules. This wiki follows the C4 model: context and container pages here, component detail in the linked source knowledge bases.

```mermaid
flowchart LR
  staff["Prison staff"] --> dps["hmpps-digital-prison-services"]
  staff --> hosts["Other HMPPS web apps"]
  dps --> connect["hmpps-connect-dps-components"]
  hosts --> connect
  hosts --> perms["hmpps-prison-permissions-lib"]
  connect -->|"GET /components"| mfc["hmpps-micro-frontend-components"]
  dps --> ext["HMPPS Auth, Prison API, Prisoner Search, Contentful, Redis"]
  mfc --> ext
  perms --> ext
```

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| hmpps-digital-prison-services | DPS homepage, prisoner search, caseload switching, diet report, Contentful pages | [index](../hmpps-digital-prison-services/index.md) |
| hmpps-micro-frontend-components | Express service returning shared header/footer HTML and user metadata at `GET /components` | [index](../hmpps-micro-frontend-components/index.md) |
| hmpps-connect-dps-components | npm middleware that calls the components service, with fallbacks, CSP merging and caseload/allocation data | [index](../hmpps-connect-dps-components/index.md) |
| hmpps-prison-permissions-lib | npm library deciding which prisoner data a user may read, edit or delete | [index](../hmpps-prison-permissions-lib/index.md) |

## Pages

- [System context](system-context.md): users, host apps and external systems around the platform, and what crosses the boundary.
- [Containers](containers.md): the four parts, grouping, and a relationship table with confidence and evidence.
- [Integration](integration.md): API, package and cache contracts between parts, with providers, consumers and unmatched interfaces.
- [Flows](flows.md): DPS page with shared header/footer, user access resolution, fallback, and a permission check.
- [Data](data.md): which part holds which caches and session data, and how caseload data propagates.
