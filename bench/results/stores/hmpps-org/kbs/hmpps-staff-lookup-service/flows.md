---
title: Runtime flows
summary: Sequence diagrams for the staff search request and the scheduled Microsoft Graph re-index with table swap.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsstafflookupservice/service/IndexingService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsstafflookupservice/service/SearchStaffService.kt
  - src/main/resources/swap-staff-tables.sql
---

# Runtime flows

## Staff search

```mermaid
sequenceDiagram
  participant c as Consumer
  participant api as SearchController
  participant repo as StaffRepository
  participant db as Postgres staff
  c->>api: GET /staff/search?email=abc with Bearer JWT
  api->>repo: findFirst20ByEmailLikeIgnoreCaseOrderByEmailAsc(%abc%)
  repo->>db: ILIKE query using gin trgm index
  db-->>c: up to 20 StaffDetails as JSON
```

The JWT is validated against the HMPPS Auth JWKS; any authenticated token is accepted (no role check).

## Scheduled re-index

```mermaid
sequenceDiagram
  participant cj as refresh-cronjob
  participant ic as IndexingController
  participant is as IndexingService
  participant st as IndexingStatusService
  participant g as Microsoft Graph
  participant db as Postgres
  cj->>ic: POST /admin/refresh-staffs
  ic->>is: indexAll(checkBuildRequired=true)
  is->>st: checkIndexingRequired
  alt already succeeded today
    st-->>is: false, return
  else needed
    is-->>ic: returns, work continues on Dispatchers.IO
    loop until no nextLink
      is->>g: GET users page
      is->>db: insert filtered rows into staff_temp
    end
    is->>db: swap-staff-tables.sql
    is->>db: warm-up queries a..z
  end
  is->>st: indexingComplete(success)
```

Notes:
- The HTTP call returns before indexing finishes; failures are only visible in `build_status` and Application Insights (`trackException`, `IndexBuildComplete` event).
- The next page is requested by extracting the text after `skiptoken=` from `@odata.nextLink`.
- A failed run leaves `staff_temp` partially filled. Not determined from the repository: whether `staff_temp` is cleared before the next run (the swap truncates the old table after a successful swap only).
- Schedules: dev `15 8-17/1 * * 1-5`, prod `0 */1 * * *` (`helm_deploy/values-*.yaml`).
