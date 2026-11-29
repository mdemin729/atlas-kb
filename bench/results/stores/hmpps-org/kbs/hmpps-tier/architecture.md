---
title: Architecture
summary: Context, runtime units, package layout and key design decisions of hmpps-tier, a Spring Boot/Kotlin service that calculates and serves probation tiers.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/HmppsTier.kt
  - helm_deploy/hmpps-tier/values.yaml
  - helm_deploy/hmpps-tier/templates/recalcuate-all-cases.yaml
  - helm_deploy/hmpps-tier/templates/export-tiers.yaml
---

# Architecture

## Context

`hmpps-tier` is a single Spring Boot (Kotlin, Java 25) service. It reacts to HMPPS domain events about a person on probation (identified by CRN), fetches case data from Delius and assessment data from OASys, computes a tier, stores it, and announces the result.

```mermaid
flowchart LR
    events["HMPPS domain events<br/>(SNS to SQS)"] -->|"hmppsdomaineventsqueue"| tier["hmpps-tier"]
    tier -->|"GET /tier-details, /probation-cases"| delius["tier-to-delius<br/>(Probation Integration API)"]
    tier -->|"GET tier-assessment, predictors"| arns["hmpps-assess-risks-and-needs (ARNS)"]
    tier -->|"client_credentials token"| auth["HMPPS Auth"]
    tier -->|"feature flags"| flipt["Flipt"]
    tier -->|"tier.calculation.* events"| topic["SNS topic<br/>hmppscalculationcompletetopic"]
    tier --- db[("PostgreSQL<br/>tier_calculation, tier_summary")]
    consumers["API consumers<br/>(ROLE_HMPPS_TIER)"] -->|"GET /v2 /v3 ..."| tier
    export["export-tiers CronJob"] -->|"reads"| db
    export -->|"CSV"| s3[("S3 export bucket")]
```

## Runtime units

The same container image (`ghcr.io/ministryofjustice/hmpps-tier`) is used in two modes:

| Unit | What it does | Evidence |
|---|---|---|
| Web/listener deployment (2 replicas) | Serves REST API, listens to the SQS queue, publishes to SNS | `helm_deploy/hmpps-tier/values.yaml` |
| `recalculate-tiers` CronJob | Starts the app with `FULL-RECALCULATION_ENABLED=true` and `MESSAGING_CONSUMER_ENABLED=false`; `FullRecalculationRunner` queues a recalculation event for every active CRN and exits | `helm_deploy/hmpps-tier/templates/recalcuate-all-cases.yaml`, `src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/cronjob/FullRecalculationRunner.kt` |
| `export-tiers` CronJob | Python script (`helm_deploy/hmpps-tier/scripts/export.py`) copies recent V3 results from Postgres to S3 as CSV, weekdays 06:00 Europe/London | `helm_deploy/hmpps-tier/templates/export-tiers.yaml` |

## Packages (`uk.gov.justice.digital.hmpps.hmppstier`)

| Package | Responsibility |
|---|---|
| `controller` | REST controllers: `TierV2Controller`, `TierV3Controller`, deprecated `LegacyTierController`, `TriggerTierCalculationController` |
| `service` | `TierCalculationService` (orchestration), `TierUpdater` (persistence), `TierV2Reader`/`TierV3Reader` (read side), `RecalculationService`, `TelemetryService` |
| `service/calculation` | Pure calculators: see [Tier calculation](components/tier-calculation.md) |
| `service/api`, `client` | Adapters over Delius (`DeliusApiClient`) and ARNS (`ArnsApiClient`) WebClients, plus DTOs |
| `messaging/consumer`, `messaging/publisher` | SQS listener, SNS publisher, event DTOs |
| `jpa` | `TierCalculationEntity`, `TierSummaryEntity`, repositories |
| `domain`, `model` | Calculation inputs/enums; API response DTOs |
| `config`, `flags` | WebClient/OAuth2, Flipt, OpenAPI, telemetry, exception handling, `FeatureFlags` |

## Key design decisions

- **Event-driven recalculation, pull-style inputs.** Events carry only a CRN; the service always re-fetches full inputs from Delius and ARNS, so events never need to carry state (`TierCalculationService.calculateTier`).
- **Two tier models side by side.** Each calculation computes the legacy V2 model (protect A–D + change 0–3, `ProtectLevelCalculator`/`ChangeLevelCalculator`, deprecated) and the V3 single-axis tier (A–G, `TierCalculator`). Feature flags `tier-v3-calculation` and `tier-v3-events` (Flipt) control whether V3 values are stored and which version the events point to. See [Data model](data-model.md).
- **Append-only history plus summary.** `tier_calculation` keeps every calculation as JSONB with all inputs; `tier_summary` holds one row per CRN for fast reads and tier counts.
- **Lazy calculation on read.** If no summary or calculation exists for a CRN, the readers calculate on demand (`OnDemandRecalculation`).
- **Full recalculation via the queue.** Both the cron job and `POST /calculations` put `internal.recalculate-tier` messages on the service's own domain events queue in batches of 10, so recalculation shares retry/DLQ behaviour with normal events.
- **Virtual threads** enabled (`spring.threads.virtual.enabled`); the blocking WebClient calls use `.block()`.
- **Security.** JWT resource server (HMPPS Auth JWKS) for inbound; OAuth2 client credentials (registrations `tier-to-delius-api`, `assessment-api`) for outbound.

## Related pages

[Interfaces](interfaces.md), [Flows](flows.md), [Tier calculation](components/tier-calculation.md), [Development](development.md).
