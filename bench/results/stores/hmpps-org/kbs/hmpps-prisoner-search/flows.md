---
title: Runtime flows
summary: Sequence diagrams for the main runtime scenarios - NOMIS event sync, domain-event enrichment, scheduled index refresh and a search request.
order: 60
sources:
  - hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/services/PrisonerSynchroniserService.kt
  - hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/services/RefreshIndexService.kt
  - hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/listeners/PopulateIndexListener.kt
  - hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/services/events/HmppsDomainEventEmitter.kt
---

# Runtime flows

## 1. NOMIS offender event updates the index

```mermaid
sequenceDiagram
  participant q as offenderqueue (SQS)
  participant l as OffenderEventListener
  participant s as PrisonerSynchroniserService
  participant p as prison-api
  participant os as OpenSearch
  participant pub as publish queue
  q->>l: message with eventType
  l->>s: sync via IndexListenerService
  s->>os: getSummary (document, seqNo, primaryTerm)
  s->>p: GET /api/prisoner-search/offenders/{offenderNo}
  s->>os: update with ifSeqNo and ifPrimaryTerm
  alt result UPDATED
    s->>pub: prisoner.updated with categoriesChanged
    s->>pub: received, released or convicted-status events if applicable
  else NOOP
    s->>s: track no-change telemetry
  end
```

If the document does not exist, all domain sources are queried and the document is created, followed by `prisoner.created`. Version conflicts are requeued; other failures go to the DLQ and are retried by a cronjob every 10 minutes.

## 2. Domain event updates one slice

`DomainEventListener` reads `hmppsdomainqueue`; for `person.alerts.changed` it calls `reindexAlerts`: fetch active alerts from `alerts-api`, write only `alerts` via `updateAlerts`, and if changed emit a diff plus `prisoner.alerts-updated` (alerts added/removed). Incentive, restricted-patient, CSRA and complexity-of-need events work the same way for their own fields.

## 3. Scheduled index refresh

```mermaid
sequenceDiagram
  participant cj as Cronjob (BatchManager)
  participant r as RefreshIndexService
  participant iq as index queue
  participant pl as PopulateIndexListener
  participant n as nomis-prisoner-api
  cj->>r: startFullIndexRefresh or startActiveIndexRefresh
  r->>iq: REFRESH_INDEX or REFRESH_ACTIVE_INDEX
  iq->>pl: message
  pl->>n: get ID ranges (page size 1000)
  pl->>iq: REFRESH_PRISONER_PAGE per range
  iq->>pl: page message
  pl->>n: get prison numbers in range
  pl->>iq: REFRESH_PRISONER per prisoner
  iq->>pl: prisoner message
  pl->>r: refreshPrisoner (compare, save, emit diff events)
```

The refresh aborts if messages are already on the index queue. The batch process closes its Spring context after queuing.

## 4. Search request

A client sends `POST /prisoner-search/match-prisoners` with a JWT. Spring Security checks the role, `PrisonerSearchService` builds an OpenSearch query from `SearchCriteria`, `SearchClient.search` executes it against `prisoner-search`, and results are mapped to `Prisoner` objects, optionally limited by `responseFields`.
