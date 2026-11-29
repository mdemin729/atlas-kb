---
title: HMPPS Domain Events
summary: Reference catalogue of HMPPS domain event contracts - an envelope JSON Schema and AsyncAPI message specs per event - plus scripts that bootstrap specs from Application Insights.
order: 0
sources:
  - README.md
---
# HMPPS Domain Events

This repository is the reference point for every HMPPS (prison and probation) domain event. Domain events are business-level notifications published by small domain services when significant work completes, so that other services can react (choreography). Messages go to a shared SNS topic per environment, defined in `cloud-platform-environments`, and consumers filter SQS queues on the `eventType` message attribute.

The repo holds no deployed code. It contains the envelope JSON Schema (`schema/hmpps-domain-event.json`), roughly 250 curated AsyncAPI message definitions in `spec/schemas/`, about 300 auto-discovered, unclaimed ones in `spec/auto/`, and Python scripts in `script/` that sample live dev messages from Application Insights.

Technologies: JSON Schema, AsyncAPI 3.0 YAML, Python 3 (requests, PyYAML, hiyapyco, pathvalidate, check-jsonschema), Azure Application Insights, AWS SNS/SQS (documented only).

```mermaid
flowchart LR
    pubs["Publishing services"] -->|"SNS events"| sns["SNS topic per env"]
    sns --> logger["hmpps-domain-event-logger"] --> ai["Application Insights"]
    ai -->|"script/"| repo["hmpps-domain-events"]
    repo -->|"$ref message specs"| pubs
```

## Pages

- [Architecture](architecture.md) - context, parts, design decisions, directory layout.
- [Event specifications](components/event-specs.md) - spec file format, curated vs auto vs override, publisher directories.
- [Generator scripts](components/generator-scripts.md) - how specs are generated from Application Insights; env vars; known issue.
- [Interfaces](interfaces.md) - provided event contracts and schema; consumed services and packages.
- [Glossary](glossary.md) - domain terms (NOMS, DPS/NOMIS, TAP, claimed specs).
