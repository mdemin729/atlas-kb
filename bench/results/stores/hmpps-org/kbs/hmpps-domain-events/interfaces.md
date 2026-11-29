---
title: Interfaces
summary: What this repo provides (envelope schema and AsyncAPI definitions of HMPPS domain event topics) and what it consumes (Application Insights query API, event logger data, Python packages).
order: 40
provides:
  - kind: other
    name: "schema/hmpps-domain-event.json"
    note: JSON Schema for the HMPPS domain event envelope
  - kind: topic
    name: "person.alert.created"
  - kind: topic
    name: "prison.case-note.published"
  - kind: topic
    name: "pre-sentence.report.completed"
  - kind: topic
    name: "accredited-programmes-community.programme.started"
  - kind: topic
    name: "accredited-programmes-community.programme.complete"
  - kind: topic
    name: "accredited-programmes-community.referral.status-updated"
  - kind: topic
    name: "approved-premises.application.submitted"
  - kind: topic
    name: "approved-premises.application.assessed"
  - kind: topic
    name: "restricted-patients.patient.added"
  - kind: topic
    name: "restricted-patients.patient.removed"
  - kind: topic
    name: "restricted-patients.patient.supporting-prison-changed"
  - kind: topic
    name: "prison-users.user.account.unlocked"
  - kind: topic
    name: "prison-users.user.name.updated"
  - kind: topic
    name: "prison-visit-booker.visitor-linked"
  - kind: topic
    name: "prison-visit-booker.visitor-request-approved"
  - kind: topic
    name: "prison-visit-booker.visitor-request-rejected"
  - kind: topic
    name: "prison-visit-allocation.balance.reset"
  - kind: topic
    name: "prison-visit-allocation.adjustment.created"
consumes:
  - kind: service
    name: "hmpps-domain-event-logger"
    note: Its customEvents in Application Insights are the source of sampled messages
  - kind: service
    name: "api.applicationinsights.io"
    note: Query API, GET /v1/apps/{guid}/query
  - kind: package
    name: "requests"
  - kind: package
    name: "PyYAML"
  - kind: package
    name: "hiyapyco"
  - kind: package
    name: "pathvalidate"
---
# Interfaces

The repo exposes no runtime endpoints. Its "interface" is a set of documents other repositories reference. Only a representative subset of the ~250 curated event definitions is in the frontmatter list; the full set is the files under `spec/schemas/` (see [Event specifications](components/event-specs.md)). Event names are the `name:` value inside each file, not the file name.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| other | `schema/hmpps-domain-event.json` | Envelope: required `eventType`, `version`, `occurredAt`; optional `description`, `detailUrl`, `additionalInformation`, `personReference` | `schema/hmpps-domain-event.json` |
| topic | `person.alert.created` | Alerts service event; example `detailUrl` on alerts-api | `spec/schemas/alerts/person-alert-created.yaml` |
| topic | `prison.case-note.published` | | `spec/schemas/prison/case-note-published.yml` |
| topic | `pre-sentence.report.completed` | | `spec/schemas/pre-sentence/pre-sentence_report_completed.yml` |
| topic | `accredited-programmes-community.programme.started` / `.programme.complete` / `.referral.status-updated` | | `spec/schemas/accredited-programmes-community/` |
| topic | `approved-premises.application.submitted` / `.application.assessed` | | `spec/schemas/approved-premises/` |
| topic | `restricted-patients.patient.added` / `.removed` / `.supporting-prison-changed` | | `spec/schemas/restricted-patients/` |
| topic | `prison-users.user.account.unlocked`, `prison-users.user.name.updated` | | `spec/schemas/prison-users/` |
| topic | `prison-visit-booker.visitor-linked` / `.visitor-request-approved` / `.visitor-request-rejected` | | `spec/schemas/prison-visit-booker/` |
| topic | `prison-visit-allocation.balance.reset` / `.adjustment.created` | | `spec/schemas/prison-visit-allocation/` |
| topic | other curated families (contacts-api, court-appearances, external-movements, official-visits, incentives, csip, ...) | Names per file `name:` field | `spec/schemas/**` |
| topic | unclaimed events (activities, adjudication, CAS3 accommodation, ...) | Auto-generated, unreviewed | `spec/auto/**` |

These are messages published via SNS by their owning services (shared topic per environment, filterable by the `eventType` message attribute; README). This repository does not publish them.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-domain-event-logger` | Role name filtered in KQL (`cloud_RoleName`) | `script/lib/application_insights.py:24` |
| service | `api.applicationinsights.io` | `GET /v1/apps/{APP_INSIGHTS_APPLICATION_GUID}/query` with `X-Api-Key` | `script/lib/application_insights.py:14` |
| datastore | Application Insights `customEvents` | Read-only KQL queries | `script/lib/application_insights.py` |
| package | `requests`, `PyYAML`, `hiyapyco`, `pathvalidate` | Pinned versions | `script/requirements.txt` |
| other | env `APP_INSIGHTS_APPLICATION_GUID`, `APP_INSIGHTS_API_KEY` | Required by scripts (names only) | `script/lib/application_insights.py:8` |
| other | `https://asyncapi.com/definitions/3.0.0/messageObject.json` | Schema used for validating specs (manual `check-jsonschema`) | `README.md` |
