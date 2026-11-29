---
title: Flows
summary: Runtime scenarios in hmpps-tier - event-driven calculation, on-demand read, and full recalculation via cron or POST /calculations.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/messaging/consumer/DomainEventListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/TierCalculationService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/RecalculationService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/service/TierV3Reader.kt
---

# Flows

## 1. Domain event triggers a calculation

```mermaid
sequenceDiagram
    participant q as SQS hmppsdomaineventsqueue
    participant l as DomainEventListener
    participant s as TierCalculationService
    participant d as tier-to-delius
    participant a as ARNS
    participant u as TierUpdater
    participant p as DomainEventPublisher
    q->>l: message (SQSMessage wrapping DomainEvent)
    l->>l: drop OASys events not in trigger list
    l->>s: calculateTierForCrn(crn, source)
    s->>d: GET /tier-details/crn
    s->>a: GET tier-assessment and predictors
    s->>s: ProtectLevel, ChangeLevel, TierCalculator
    s->>u: updateTier (save calculation, upsert summary)
    u-->>s: isUpdated
    s->>p: update(crn, isUpdated, uuid)
    p->>p: publish tier.calculation.complete, and .changed if updated
```

The listener retries up to 3 times with 300 ms backoff on REST/DB transient exceptions (`RETRYABLE_EXCEPTIONS`), then reports to Sentry and rethrows so SQS redelivers and eventually dead-letters. Special cases: `probation-case.deleted.gdpr` deletes the CRN's data; `probation-case.merge.completed` calculates the target and deletes the source CRN; `probation-case.unmerge.completed` calculates both the unmerged and reactivated CRNs.

## 2. Read with on-demand calculation

`TierV3Reader.getLatestTierByCrn`: read `tier_summary` → else latest `tier_calculation` (and back-fill the summary) → else calculate with `OnDemandRecalculation` (which also stores and publishes events). Batch reads (`POST /v3/crns/tier`) reject more than 20 CRNs.

## 3. Full or limited recalculation

```mermaid
sequenceDiagram
    participant c as CronJob recalculate-tiers or POST /calculations
    participant r as RecalculationService
    participant d as tier-to-delius
    participant q as SQS hmppsdomaineventsqueue
    c->>r: recalculateAll or recalculate(crns)
    r->>d: GET /probation-cases (all only)
    loop batches of 10 CRNs
        r->>q: sendMessageBatch internal.recalculate-tier
    end
    q-->>c: processed later by flow 1
```

The cron job runs the app with `full-recalculation.enabled` and the consumer disabled, so only the running deployment consumes the messages. Schedules: dev Monday 08:00 UTC, prod Friday 18:00 UTC (`helm_deploy/values-*.yaml`). `additionalInformation.recalculationSource` (`FullRecalculation` / `LimitedRecalculation`) is preserved into the stored `changeReason`/telemetry.
