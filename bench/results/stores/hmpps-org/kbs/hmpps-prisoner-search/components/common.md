---
title: Common module
summary: The shared Gradle library holding the Prisoner OpenSearch document model, the index name constant and SearchClient used by both the search API and indexer.
order: 50
sources:
  - common/build.gradle.kts
  - common/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/common/model/Prisoner.kt
  - common/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/common/services/SearchClient.kt
  - common/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/common/config/OpenSearchIndexConfiguration.kt
---

# Common module

Package `uk.gov.justice.digital.hmpps.prisonersearch.common`. Included by both apps as `implementation(project(":common"))`; not published to a registry (not determined from the repository beyond its `build.gradle.kts`).

| Item | Purpose |
|---|---|
| `model/Prisoner.kt` | The OpenSearch document class, annotated for Spring Data mapping; the schema contract between indexer and search API |
| `model/*` (`PrisonerAlert`, `PrisonerAlias`, `CurrentIncentive`, `CurrentCsra`, `Address`, `Identifier`, `Language`, `MainOffence`, `Offence`, `PersonalCareNeed`, `PhoneNumber`, `EmailAddress`) | Nested document types |
| `model/CanonicalPnc.kt` | PNC number normalisation (tested in `CanonicalPncKtTest`) |
| `model/PrisonerDifference.kt` | `DiffCategory` and difference types used for `categoriesChanged` in updated events |
| `config/OpenSearchIndexConfiguration.kt` | `PRISONER_INDEX = "prisoner-search"` |
| `services/SearchClient.kt` | Wraps `RestHighLevelClient.search`/`count` with one retry on HTTP 502; `getAlias()` returns the index name |
| `config/ApplicationInsightsConfiguration.kt` | Telemetry configuration shared by both apps |

Changing `Prisoner` affects the index mapping (created via `createMapping(Prisoner::class.java)` in the indexer) and every search response. See `hmpps-prisoner-search-indexer/AddingNewField.md` for the procedure.
