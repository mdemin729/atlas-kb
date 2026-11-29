---
title: Glossary
summary: Terms used in HMPPS domain events - envelope fields, NOMS identifiers, DPS vs NOMIS source, auto vs claimed specs, and related systems.
order: 50
sources:
  - README.md
  - spec/schemas/alerts/person-alert-created.yaml
  - spec/schemas/contacts-api/README.md
  - spec/override/incident/report-created.yaml
---
# Glossary

| Term | Meaning |
|---|---|
| HMPPS | His Majesty's Prison and Probation Service. |
| Domain event | Business-level notification broadcast when significant activity completes in a domain; enables choreographed processes. |
| Envelope | Common message structure in `schema/hmpps-domain-event.json`. |
| `eventType` | Event name such as `person.alert.created`; also the SNS message attribute used for SQS filtering. |
| `detailUrl` | URL of the publisher's API where full detail can be fetched. |
| `additionalInformation` | Event-specific small payload (IDs, codes, `source`). |
| `personReference.identifiers` | List of `{type, value}`, e.g. type `NOMS` (prisoner number like `A7779DY`). |
| DPS / NOMIS | Values of `additionalInformation.source`: Digital Prison Services vs the legacy NOMIS system (changes synced from it). |
| Claimed / unclaimed | Curated spec in `spec/schemas` vs auto-discovered spec still in `spec/auto`. |
| Override | File in `spec/override` merged into a regenerated auto spec. |
| `hmpps-domain-event-logger` | Service that logs every domain event to Application Insights; used as the sampling source. |
| Personal Relationships API | Renamed Contacts API; events keep `contacts-api.*` plus newer `personal-relationships-api.*`. |
| TAP | Temporary absence (`external-movements/tap-*` directories). |
| CAS2 / CAS3 / Approved Premises | Community accommodation services whose events appear in specs. |
