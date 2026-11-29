---
title: Component API
summary: HTTP endpoints for header/footer components, their auth, response shape, the develop preview routes and operational endpoints.
order: 20
sources:
  - server/routes/componentRoutes.ts
  - server/routes/developRoutes.ts
  - server/controllers/componentsController.ts
  - server/services/componentRenderer.ts
  - server/services/contentSecurityPolicyService.ts
  - server/middleware/setUpHealthChecks.ts
---

# Component API

## Endpoints

| Route | Auth | Purpose |
|---|---|---|
| `GET /components?component=header&component=footer` | `x-user-token` JWT | Returns `{ header?, footer?, meta }`. Unknown/absent component names return `{}` |
| `GET /header` (deprecated) | `x-user-token` | Single `Component` |
| `GET /footer` (deprecated) | `x-user-token` | Single `Component` |
| `GET /develop/`, `/develop/all`, `/develop/header`, `/develop/footer` | HMPPS Auth login | Full HTML preview pages for development |
| `GET /api-docs` | none | Swagger UI from generated OpenAPI spec |
| `GET /health`, `/ping`, `/info` | none | Health (checks `hmppsAuth`, optionally `tokenVerification`), liveness, build info |

Query parameter `caseloadChangeNotification=true` (on `/components` and `/header`) makes the header's change-caseload link carry `?caseloadChanged=true`, only for NOMIS users with an active caseload.

## Response shape

`Component` = `{ html, css: string[], javascript: string[] }`. The footer has no JS (`hasJavascript: false`). `meta` (`SharedData`) holds `activeCaseLoad`, `caseLoads`, `services`, `allocationJobResponsibilities`, and `cspDirectives`. Types: `server/interfaces/externalContract.ts`.

## Behaviour notes

- Auth: `expressjwt` with issuer `${HMPPS_AUTH_URL}/issuer`, RS256, JWKS at `${HMPPS_AUTH_URL}/.well-known/jwks.json`. Failures return 401 `Unauthorised`.
- `populateCurrentUser` decodes the token (name, user_id, authorities, client_id), strips the `ROLE_` prefix from roles, and for `auth_source === 'nomis'` enriches with `UserService.getPrisonUserAccess`.
- CSP directives: always `font-src`/`img-src`/`script-src`/`style-src` for the service's own `INGRESS_URL`; prison users additionally get `form-action` for new and old DPS (prisoner search form).
- Footer links come from Contentful `managedPageCollection` (title, slug → `${NEW_DPS_URL}/${slug}`) if enabled, else four hard-coded links (accessibility, terms-and-conditions, privacy-policy, cookies-policy).
- Header links: `${NEW_DPS_URL}/change-caseload`, `${OLD_DPS_URL}/prisoner-search`, `${HMPPS_AUTH_URL}/account-details`, `${NEW_DPS_URL}#homepage-services`.
- Rendered via Nunjucks templates `components/header.njk` / `footer.njk`; CSS/JS URLs are `INGRESS_URL` + `assetMap('/assets/css|js/<name>…')`.
