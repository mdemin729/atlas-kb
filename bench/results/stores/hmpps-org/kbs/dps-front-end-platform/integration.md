---
title: Integration
summary: Contracts between the DPS front-end platform's parts - the components API, shared npm packages, caches and shared upstream APIs - with providers, consumers and a list of unmatched interfaces.
order: 30
sources:
  - hmpps-digital-prison-services/interfaces.md
  - hmpps-micro-frontend-components/interfaces.md
  - hmpps-connect-dps-components/interfaces.md
  - hmpps-prison-permissions-lib/interfaces.md
---

# Integration

## Internal contracts

| Contract | Kind | Provider | Consumers | Confidence | Details |
|---|---|---|---|---|---|
| `GET /components` | http-endpoint | hmpps-micro-frontend-components | hmpps-connect-dps-components | confirmed | Query `component=header&component=footer`, `library=<version>`, optional `caseloadChangeNotification=true`; header `x-user-token`. Returns `{header, footer, meta}`. See [connect › Interfaces](../hmpps-connect-dps-components/interfaces.md), [components › Interfaces](../hmpps-micro-frontend-components/interfaces.md) |
| service `hmpps-micro-frontend-components` | service | hmpps-micro-frontend-components | hmpps-connect-dps-components | confirmed | Base URL via host `componentApiConfig`; also the CSP origin |
| `@ministryofjustice/hmpps-connect-dps-components` | package | hmpps-connect-dps-components | hmpps-digital-prison-services | confirmed | `getFrontendComponents`, `retrieveCaseLoadData`, `retrieveAllocationJobResponsibilities` |
| `GET /header`, `GET /footer` | http-endpoint | hmpps-micro-frontend-components | none known | n/a | Deprecated in favour of `/components` |
| `hmpps-digital-prison-services-components` (`COMPONENT_API_URL`) | service | presumably hmpps-micro-frontend-components | hmpps-digital-prison-services | inferred | Name differs from the provider's service name |
| `res.locals.feComponents` | in-process contract | connect-dps-components | host app templates (DPS) | confirmed | `header`, `footer`, `cssIncludes`, `jsIncludes`, `sharedData?` |
| `res.locals.user` caseload/role fields | in-process contract | host app, connect-dps-components | hmpps-prison-permissions-lib | inferred | permissions-lib README cites connect middleware as a source of `caseLoads`, `activeCaseLoad`, `activeCaseLoadId` |
| `applicationInfo` | datastore (Redis key) | services cronjob | components web app | confirmed | `ServiceActiveAgencies[]`; both ends in one repo |
| CLI `hmpps-connect-dps-components` | cli | hmpps-connect-dps-components | developers of host apps | n/a | `npx` installer applies `patch.diff` to a template app |

### Shared data between caller and service

The components service computes caseloads and allocation policies and returns them in `meta` (`sharedData`). The library's `retrieveCaseLoadData` / `retrieveAllocationJobResponsibilities` reuse it and only call Prison API (`GET /api/users/me/caseLoads`) or Allocations API (`GET /prisons/{prisonId}/staff/{staffId}/job-classifications`) when the session lacks it. See [connect › Architecture](../hmpps-connect-dps-components/architecture.md).

## Shared upstream APIs (external, used by several parts)

The names are matched by convention (the sources spell them differently), so they are inferred to be the same services.

| Upstream | DPS | Components service | connect-dps-components | permissions-lib |
|---|---|---|---|---|
| HMPPS Auth (`hmpps-auth`) | OAuth sign-in | JWKS, client credentials | system token via host | system token via host |
| Prison API (`prison-api` / "Prison API") | `GET /api/prison/roll-count/{prisonId}/summary`, `PUT /api/users/me/activeCaseLoad` | `PUT /api/users/me/activeCaseLoad` | `GET /api/users/me/caseLoads` | - |
| Allocations API | - | `GET /prisons/{prisonCode}/staff/{staffId}/job-classifications` | same path (`{prisonId}`) | - |
| Locations Inside Prison API | `GET /locations/prison/{prisonId}/residential-first-level` | same path | - | - |
| Prisoner Search (`prisoner-search` / `hmpps-prisoner-search`) | `GET /prison/{prisonId}/prisoners` and others | - | - | `GET /prisoner/{prisonerNumber}` |
| Contentful | GraphQL: what's new, outage, managed pages | GraphQL `managedPageCollection` | - | - |
| Redis | sessions, token store | cache, sessions, tokens | - | - |

## Shared packages

All of the following are MoJ/open-source packages not provided inside this system: `@ministryofjustice/hmpps-rest-client` (DPS, components, connect, permissions-lib), `@ministryofjustice/hmpps-auth-clients` (DPS, components, connect), `@ministryofjustice/hmpps-azure-telemetry` (DPS, components), `govuk-frontend` (DPS, components, connect), `express`, `nunjucks`.

## Unmatched interfaces

Consumed, no provider in this system (external systems or names not shown):

- Services: `hmpps-auth`, `prison-api`, `allocations-api`, `prisoner-search` / `hmpps-prisoner-search`, `hmpps-health-and-medication-api`, `hmpps-locations-inside-prison-api`, `hmpps-token-verification-api`, Manage Users API, Prison Register API, Contentful, Gotenberg.
- Endpoints: `GET /api/users/me/caseLoads`, `GET /prisons/{prisonId}/staff/{staffId}/job-classifications`, `GET /api/prison/roll-count/{prisonId}/summary`, `PUT /api/users/me/activeCaseLoad`, `GET /locations/prison/{prisonId}/residential-first-level`, `GET /prison/{prisonId}/prisoners`, `GET /prisons/{prisonId}/filters`, `GET /prisons`, `GET /prisonusers/{username}/caseloads`, `GET /prisoner/{prisonerNumber}`, `GET /info` on many HMPPS services.
- Topic: `sqs-hmpps-audit` (DPS publishes via `@ministryofjustice/hmpps-audit-client`; consumer outside this system).
- Datastores: `redis` (DPS), `Redis` (components service).

Provided, no consumer in this system:

- `hmpps-prison-permissions-lib` package: no consumer among these four.
- DPS pages (`GET /`, `/prisoner-search`, `/dietary-requirements`, `/whats-new`, `/change-caseload`, `/global-search`, `GET /api/prisoner/{prisonerNumber}/image/data`) are browser-facing.
- Components service `GET /api-docs`, `GET /health`, `GET /ping`, `GET /info`, `/develop*`, deprecated `/header` and `/footer`; DPS `GET /health`, `/ping`.
- Note: the components service's `GET /info` is also consumed by its own cronjob against other services, not against itself.
