---
title: hmpps-tier
summary: Spring Boot/Kotlin service that calculates probation tiers from Delius and OASys data on domain events, stores them in Postgres, serves them over REST and publishes tier events.
order: 0
sources:
  - README.md
  - build.gradle.kts
---

# hmpps-tier

`hmpps-tier` calculates the "tier" of a person on probation (identified by CRN). It listens to HMPPS domain events over SQS, fetches case data from the Probation Integration `tier-to-delius` API and assessment data from the Assess Risks and Needs (ARNS) API, computes the tier, stores the full calculation, and publishes `tier.calculation.complete` / `tier.calculation.changed` events to SNS.

It also serves the stored tiers through versioned REST APIs: V3 (single A–G tier) and V2 (legacy protect A–D plus change 0–3), plus a deprecated unversioned alias. Every calculation produces both results. Scheduled Kubernetes CronJobs trigger full recalculation and export tiers to S3.

Technologies: Kotlin, Spring Boot (WebMVC, WebClient, JPA, Security OAuth2), PostgreSQL with Flyway, `hmpps-sqs-spring-boot-starter`, Flipt feature flags, Sentry, Helm on Cloud Platform, GitHub Actions.

```mermaid
flowchart LR
    ev["Domain events (SQS)"] --> tier["hmpps-tier"]
    tier --> delius["tier-to-delius"]
    tier --> arns["ARNS"]
    tier --> sns["SNS tier.calculation.*"]
    tier --- pg[("PostgreSQL")]
    api["API clients"] --> tier
```

## Pages

- [Architecture](architecture.md) — Context, runtime units, package layout and design decisions.
- [Interfaces](interfaces.md) — REST endpoints, events, datastores and upstream services, with evidence.
- [Tier calculation](components/tier-calculation.md) — V3 A–G rules, provisional logic and legacy V2 levels.
- [Flows](flows.md) — Event-driven calculation, on-demand reads and full recalculation.
- [Data model](data-model.md) — `tier_calculation` and `tier_summary` tables and migrations.
- [Development](development.md) — Build, run, test, CI/CD and deployment.
- [Glossary](glossary.md) — Domain terms and project-specific names.
