---
title: Dietary requirements report
summary: How /dietary-requirements lists prisoners' diets and allergies from Health and Medication API, builds faceted filters, audits access and prints a PDF via Gotenberg.
order: 20
sources:
  - server/controllers/dietaryRequirementsController.ts
  - server/routes/dietaryRequirementsRouter.ts
  - server/data/gotenbergApiClient.ts
  - server/data/healthAndMedicationRestApiClient.ts
  - server/services/auditService.ts
---
# Dietary requirements report

Feature for prison catering staff. Available only to users with role `DIET_AND_FOOD_ALLERGIES_REPORT` (`Role.DietAndAllergiesReport`); others get the `notFound` view.

## Routes (`server/routes/dietaryRequirementsRouter.ts`)

| Route | Handler | Purpose |
|---|---|---|
| `GET /dietary-requirements` | `get()` | Paged list (25 per page, or `showAll`) for the active caseload with sorting by name/number or location |
| `POST /dietary-requirements` | `post()` | Converts the filter form body into a query string and redirects to the GET |
| `GET /dietary-requirements/filters` | `getFilterCounts()` | JSON filter counts (used by `assets/js/dynamicFilters.ts`) |
| `GET /dietary-requirements/print-all` | `printAll()` | Renders all matching rows as a PDF |

## Behaviour

- Data comes from the Health and Medication API with the user's `clientToken`: `GET /prisons/{prisonId}` and `GET /prisons/{prisonId}/filters` (`server/data/healthAndMedicationRestApiClient.ts`). The prison is the user's `activeCaseLoadId`.
- **Faceted counts**: `fetchFacetedFilters` makes four filter calls (unconstrained, constrained by dietary, by location, by recent arrival) and merges them so each facet's count reflects the other selected facets, but not its own group.
- The location and recent-arrival (`ARRIVED_LAST_3_DAYS`) filters appear only when `config.features.locationAndRecentArrivalFilters` is true.
- `formatPrisoner` sorts dietary entries and renders `*_OTHER` codes as `Other: <comment>`.
- Every view and print writes an audit record (`VIEW_DIET_REPORT`, `PRINT_DIET_REPORT`, subject type `CASELOAD_ID`) via `AuditService`, only when `AUDIT_ENABLED=true`.

## PDF generation

`PdfRenderingService.renderDietReport` renders the Nunjucks templates in `server/views/pages/dietaryRequirements/print/` (content, header, footer, plus `pdfLayout.njk`) to HTML and posts it to Gotenberg `POST {GOTENBERG_API_URL}/forms/chromium/convert/html` as multipart (`server/data/gotenbergApiClient.ts`). Defaults are A4 with 140px top/bottom margins. A comment notes that CSS `@page` overrides request margins (known Gotenberg bug). Gotenberg is a sidecar deployment in the same Helm chart, 20s timeouts by default.
