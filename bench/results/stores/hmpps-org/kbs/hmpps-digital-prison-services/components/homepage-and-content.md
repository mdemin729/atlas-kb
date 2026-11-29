---
title: Homepage, search and Contentful content
summary: The DPS homepage, prisoner/global search, caseload switching, What's New posts, outage banner and managed pages, with their routes, roles and caches.
order: 30
sources:
  - server/routes/index.ts
  - server/controllers/homepageController.ts
  - server/services/contentfulService.ts
  - server/routes/managedPageRouter.ts
  - server/routes/whatsNewRouter.ts
  - server/services/userService.ts
  - server/data/prisonerSearchApiClient.ts
---
# Homepage, search and Contentful content

## Route inventory

| Route | Notes |
|---|---|
| `GET /` | Homepage: outage banner, service tiles, latest 3 What's New posts, establishment roll summary |
| `POST /search` | Redirects to `{DIGITAL_PRISONS_URL}/prisoner-search?keywords=..&location=..` (local) or `/global-search/results?searchText=..` (global; empty name flashes an error) |
| `GET /whats-new`, `GET /whats-new/:slug` | Paged posts and a single post from Contentful |
| `GET /accessibility-statement`, `/privacy-policy`, `/terms-and-conditions`, `/cookies-policy`, `/learn-more-about-dps` | Managed pages by slug (`server/routes/managedPageRouter.ts`) |
| `GET/POST /prisoner-search` | Local search (only if `PRISONER_SEARCH_ENABLED`) |
| `GET /global-search`, `/global-search/results` | Requires role `GLOBAL_SEARCH` (`ensureGlobalSearchUser`), flag-gated |
| `GET /api/prisoner/:prisonerNumber/image/data` | Prisoner image proxy via Prison API, flag-gated |
| `GET/POST /change-caseload` | Sets active caseload through Prison API |
| `GET /establishment-roll*` | Shows "has moved" page linking to `ESTABLISHMENT_ROLL_URL` |
| `/health`, `/info`, `/ping` | Monitoring |
| `/sign-in`, `/sign-in/callback`, `/sign-out`, `/account-details`, `/autherror` | Auth flow |

When `PRISONER_SEARCH_ENABLED` is false the search pages are served elsewhere (the redirect URL base is `serviceUrls.digitalPrisons`), which is why the homepage POST redirects there.

## Contentful

`ContentfulService` uses an Apollo Client (`ssrMode`, `no-cache`) against `{CONTENTFUL_HOST}/content/v1/spaces/{CONTENTFUL_SPACE_ID}/environments/{CONTENTFUL_ENVIRONMENT}` with a bearer `CONTENTFUL_ACCESS_TOKEN`. Content types queried: `whatsNewPostCollection`, `outageBannerCollection`, `managedPageCollection`. Rich text is converted with `@contentful/rich-text-html-renderer`, with custom rendering for embedded images/videos and asset links.

- Posts and banners can be restricted to prisons (`prisons` field); the filter shows items with no prisons or containing the active caseload.
- Outage banners are filtered by environment flags `development` / `preProduction` / `production`.
- The homepage wraps banner and What's New in `HmppsCache` (TTL via `WHATS_NEW_CACHE_TTL`, `OUTAGE_BANNER_CACHE_TTL`; units not determined here).

## Caseloads and locations

`ensureActiveCaseLoadSet` and `populateUserLocations` run on every request. `UserService.getUserLocations` calls Locations Inside Prison API `GET /locations/prison/{prisonId}/residential-first-level` with a system token, flattens active locations and skips `CADM_I`. `setActiveCaseload` does `PUT /api/users/me/activeCaseLoad` on Prison API.

## Search

`PrisonerSearchRestClient` calls Prisoner Search API: `GET /prisoner/{prisonerNumber}`, `GET /prison/{prisonId}/prisoners`, `GET /global-search`. Searches are audited (`PRISONER_SEARCH`, `GLOBAL_SEARCH`) and emit metrics via `MetricsService`.
