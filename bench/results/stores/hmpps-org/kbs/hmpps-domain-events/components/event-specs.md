---
title: Event specifications
summary: Layout, naming and file format of the AsyncAPI message specs and envelope schema, with an inventory of publisher directories under spec/schemas and spec/auto.
order: 20
sources:
  - schema/hmpps-domain-event.json
  - spec/schemas/alerts/person-alert-created.yaml
  - spec/schemas/prison-users/user-unlocked.yaml
  - spec/schemas/contacts-api/README.md
  - spec/override/incident/report-created.yaml
---
# Event specifications

## Envelope

`schema/hmpps-domain-event.json` requires `eventType` (string), `version` (integer), `occurredAt` (date-time). Optional: `description`, `detailUrl`, `additionalInformation` (free object) and `personReference.identifiers[]` of `{type, value}` (e.g. `NOMS`).

Validate an example: `check-jsonschema --schemafile=schema/hmpps-domain-event.json <example.json>`.

## Message file format

Each file is one AsyncAPI 3.0 message object: `name`, `title`, `summary`, `contentType: application/json`, and a `payload` JSON-Schema-style object with `example` values. Curated files may use `const` for `version`/`eventType` and `format: date-time` (see `spec/schemas/prison-users/user-unlocked.yaml`). Validate with `check-jsonschema --schemafile=https://asyncapi.com/definitions/3.0.0/messageObject.json <file>`.

Extensions are `.yaml` or `.yml` (both used). Note the file name does not always equal the event name, e.g. `spec/schemas/prison-users/user-unlocked.yaml` defines `prison-users.user.account.unlocked`.

## Curated vs auto vs override

- `spec/schemas/` - claimed, reviewed specs.
- `spec/auto/` - generated from dev traffic. Files are named `<rest-of-event-name-joined-by-dashes>.yaml` inside a directory named by the first segment (e.g. `spec/auto/incentives/iep-review-inserted.yaml`). May carry real-looking example data from dev.
- `spec/override/<dir>/<file>.yaml` - merged over regenerated content (only one exists: `incident/report-created.yaml`, constraining `additionalInformation.source` to `[DPS, NOMIS]`).

## Publisher directories in `spec/schemas`

| Directory | Example event names |
|---|---|
| `alerts` | `person.alert.created` |
| `accredited-programmes-community` | `accredited-programmes-community.programme.started`, `.programme.complete`, `.referral.status-updated` |
| `approved-premises` | `approved-premises.application.submitted`, `.application.assessed` |
| `case-notes`, `csip`, `non-associations`, `incentives` | person/prisoner-domain events |
| `consider-a-recall`, `create-and-vary-a-licence`, `refer-and-monitor`, `tiering`, `unpaid-work`, `pre-sentence`, `workforce` | probation-side events |
| `contacts-api` | `contacts-api.*` and `personal-relationships-api.*` (see its README; `activeCaseLoadId` deprecated) |
| `court-appearances/{appearance,movement}`, `external-movements/{tap-authorisation,tap-movement,tap-occurrence}` | movement/temporary-absence lifecycle events |
| `official-visits`, `prison-visit-allocation`, `prison-visit-booker` | visits events, e.g. `prison-visit-booker.visitor-linked` |
| `prison-offender-events` | legacy `prisoner.*` / `visitor.*` events |
| `prisoner-offender-search` | `prisoner-offender-search.*` events |
| `prison-users` | `prison-users.user.account.unlocked`, `prison-users.user.name.updated` |
| `restricted-patients` | `restricted-patients.patient.added`, `.removed`, `.supporting-prison-changed` |
| `property`, `locations-inside-prison`, `health-and-medication`, `person-record`, `manage-offences`, `manage-people-on-probation`, `offender-management`, `incident-reporting-service`, `interventions`, `prison` | other domains |

`spec/auto/` additionally contains unclaimed prefixes such as `accommodation` (CAS3), `activities`, `adjudication`, `appointments`, `applications`, `calculate-release-dates`, `event`, `intervention`, `location`, `person`.

## Adding an event

Add one file per event under `spec/schemas/<publisher>/` with realistic synthetic examples (README: do not leave real prisoner data from non-dev environments). Then reference it from the publisher's own `asyncapi.yml` via `$ref`.
