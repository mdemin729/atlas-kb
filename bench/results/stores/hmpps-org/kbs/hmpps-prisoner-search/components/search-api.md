---
title: Search API (hmpps-prisoner-search)
summary: The read-only REST search service over the prisoner OpenSearch index - resources, role model, search limits, attribute search and caching.
order: 40
sources:
  - hmpps-prisoner-search/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/search/resource/PrisonerSearchResource.kt
  - hmpps-prisoner-search/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/search/resource/AttributeSearchResource.kt
  - hmpps-prisoner-search/src/main/resources/application.yml
  - hmpps-prisoner-search/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/search/services/AlertsApiService.kt
---

# Search API (`hmpps-prisoner-search`)

Base package `uk.gov.justice.digital.hmpps.prisonersearch.search`, entry point `HmppsPrisonerSearch.kt`. It reads the `prisoner-search` index (via `common`'s `SearchClient`) and never writes to it. Its only outbound HTTP dependency is `alerts-api` (`GET /alert-types?includeInactive=true`, client credentials registration `alerts-api`) used by `ReferenceDataResource` for alert types.

## Structure

| Package | Contents |
|---|---|
| `resource/` | One controller per area (see [interfaces](../interfaces.md)); `advice/ErrorResponse.kt` |
| `services/` | `PrisonerSearchService`, `GlobalSearchService`, `PrisonersInPrisonService`, `KeywordService`, `MatchService`, `PhysicalDetailService`, `PrisonerDetailService`, `RestrictedPatientSearchService`, `PrisonerLocationService`, `ReferenceDataService`; criteria classes (`SearchCriteria`, `GlobalSearchCriteria`, `PrisonerListCriteria`, `RestrictedPatientSearchCriteria`) |
| `services/attributesearch/` | Generic attribute query engine: `AttributeSearchService`, `AtttributeResolver`, `ResponseFieldsMapper`; request model in `attributesearch/api/` (`Query`, `JoinType`, matchers per type: String, Int, Long, Boolean, Date, DateTime, Pnc, Type) |
| `config/` | `CacheConfig` (Caffeine), `GsonConfig`, `WebClientConfiguration`, `OpenApiConfiguration`, exception handler |
| `health/` | `OpenSearchHealthIndicator`, `HealthPingCheck` |

## Authorization

Method-level `@PreAuthorize` per controller. Typical role sets: `ROLE_GLOBAL_SEARCH` / `ROLE_PRISONER_SEARCH` for most search; `PRISONER_SEARCH__PRISONER__RO` added on match/global search and `/prisoner/{id}`; `ROLE_VIEW_PRISONER_DATA` on `/prisoner/{id}`; `ROLE_PRISONER_IN_PRISON_SEARCH` for `/prison/{prisonId}/prisoners`; `PRISONER_SEARCH__PRISONER_LOCATION__RO` for `/prisoner-location/*`. `/response-fields` is tagged "Developer information" and also requires global/prisoner search roles.

## Limits (`application.yml`)

| Setting | Timeout | Max results |
|---|---|---|
| `search.keyword` | 10s | 200 |
| `search.prisoner` | 10s | 3000 |
| `search.detailed` | 10s | 100 |
| `search.reference` | 10s | 300 |
| `search.location` | scroll 5 min | 10000 per scroll page |

Page size is also capped at 3000 (`spring.data.web.pageable.max-page-size`).

## Notable behaviour

- `responseFields` / `responseFieldsClient` request parameters restrict which `Prisoner` fields are returned (`ResponseFieldsMapper`).
- `SearchClient` retries once on HTTP 502 from OpenSearch.
- `/prisoner-location/all` opens an OpenSearch scroll; callers must follow `scroll-id` until it is null; the scroll expires after 5 minutes.
- Controllers tagged "Experimental" (`/keyword`, `/prisoner-detail`, `/physical-detail`, `/reference-data`) are not stable.
- Swagger UI is disabled by default and enabled in dev via env.
