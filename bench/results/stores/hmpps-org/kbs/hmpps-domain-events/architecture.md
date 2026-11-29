---
title: Architecture
summary: Structure of the hmpps-domain-events repo - envelope schema, hand-written AsyncAPI specs, auto-discovered specs, overrides and generator scripts - and how it relates to the wider HMPPS event system.
order: 10
sources:
  - README.md
  - schema/hmpps-domain-event.json
  - script/generate-asyncapi-message-specs.py
  - script/lib/application_insights.py
  - script/lib/asyncapi.py
  - spec/override/incident/report-created.yaml
---
# Architecture

This repository is a **specification catalogue**, not a running service. It contains no application code that is deployed; it holds contracts (JSON Schema and AsyncAPI message definitions) for HMPPS domain events, plus small Python scripts that bootstrap those contracts from real traffic.

## Context view

```mermaid
flowchart LR
    publishers["Publishing HMPPS services<br/>(alerts, contacts, incentives, ...)"]
    sns["Shared SNS topic per environment<br/>(defined in cloud-platform-environments)"]
    sqs["Consumer SQS queues<br/>(filter on eventType attribute)"]
    logger["hmpps-domain-event-logger"]
    ai["Azure Application Insights"]
    repo["hmpps-domain-events<br/>(this repo: schema + specs)"]
    devs["Service teams / agents"]

    publishers -->|"publish notifications"| sns
    sns --> sqs
    sns --> logger
    logger -->|"customEvents"| ai
    ai -->|"query API via script/"| repo
    devs -->|"read and add message specs"| repo
    publishers -.->|"asyncapi.yml uses $ref to specs"| repo
```

The SNS topics, queues and logger live elsewhere; the README links to the Terraform in `cloud-platform-environments` (`hmpps-domain-events-dev|preprod|prod` namespaces). This repository only documents the message contracts.

## Components

| Part | Path | Role |
|---|---|---|
| Envelope schema | `schema/hmpps-domain-event.json` | JSON Schema every domain event message must satisfy. |
| Curated specs | `spec/schemas/<publisher>/` | Hand-maintained AsyncAPI message objects, one file per event, with examples. |
| Auto-discovered specs | `spec/auto/<prefix>/` | Generated from recent dev traffic; "unclaimed" events not yet curated. |
| Overrides | `spec/override/<prefix>/` | Local YAML merged over generated specs on regeneration. |
| Generators | `script/` | Python CLI scripts that query Application Insights and build AsyncAPI YAML. |

See [Event specifications](components/event-specs.md) and [Generator scripts](components/generator-scripts.md).

## Key design decisions

- **Choreography via shared envelope.** All events share one envelope (`eventType`, `version`, `occurredAt` required; optional `description`, `detailUrl`, `additionalInformation`, `personReference.identifiers[]`). Payload detail is intentionally small; consumers follow `detailUrl` to the publisher's API.
- **Contracts live apart from publishers.** Each publisher keeps its own `asyncapi.yml` that `$ref`s message definitions here, so event docs are shared and reusable (README, "Documenting the publishing").
- **Discovery from reality.** Rather than waiting for teams to write specs, `script/generate-asyncapi-message-specs.py` samples live dev messages (via the event logger's Application Insights records) and writes them to `spec/auto/`. Teams "claim" an event by moving/curating it into `spec/schemas/`.
- **Contract preservation over uniformity.** Some publishers deviate from the generic envelope; e.g. `spec/schemas/contacts-api/README.md` states Contacts payloads use string `version` and an offset-less `occurredAt`, which `schema/hmpps-domain-event.json` (integer version, date-time) would reject. The specs document the actual contract instead.
- **Prefix = owner.** The event name prefix (first dot-separated segment) normally identifies the publishing system and decides the directory.

## Directory layout

| Path | Contents |
|---|---|
| `schema/` | Envelope JSON Schema. |
| `spec/schemas/` | Curated AsyncAPI messages, grouped by publisher (some nested, e.g. `court-appearances/appearance`, `external-movements/tap-occurrence`). |
| `spec/auto/` | Auto-generated messages by event prefix. |
| `spec/override/` | Overrides keyed `<dir>/<file>.yaml` mirroring `spec/auto`. |
| `script/`, `script/lib/` | Generators and helpers; `script/requirements.txt` pins deps. |
| `.github/dependabot.yml` | Monthly pip updates for `/script`. |

No CI workflows exist under `.github/` in this checkout.
