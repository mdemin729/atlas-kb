---
title: Fallbacks and CSP
summary: How fallback header/footer templates are rendered with Nunjucks and how updateCsp merges Content-Security-Policy directives for the cross-origin components.
order: 30
sources:
  - src/utils/fallbacks.ts
  - src/utils/updateCsp.ts
  - src/utils/utils.ts
  - src/assets/dpsComponents/header-bar.njk
  - preview/server.mts
---

# Fallbacks and CSP

## Fallback components

`src/utils/fallbacks.ts` renders `dpsComponents/header-bar.njk` and `dpsComponents/footer.njk` with the global `nunjucks.render`. This means the host app must have configured Nunjucks with `node_modules/@ministryofjustice/hmpps-connect-dps-components/dist/assets/` on its search path (the README and `scripts/patch.diff` both do this). Other templates in `src/assets/dpsComponents/` are `prison-header.njk`, `prison-footer.njk`, `external-header.njk` and `external-footer.njk`; their inclusion by the main templates is not verified here.

Template context: `isPrisonUser` (true when no user or `authSource === 'nomis'`), `user`, `dpsUrl`, `environmentName`, `authUrl`, `supportUrl`, and `initialisedName` (first initial plus last word of `displayName`, e.g. `J. Smith`, via `initialiseName` in `src/utils/utils.ts`).

SCSS (`_all.scss`, `_header-bar.scss`, `_footer.scss`) is copied to `dist/assets` and imported by the host with `@use '@ministryofjustice/hmpps-connect-dps-components/dist/assets/all'`.

## Content-Security-Policy merge

`updateCsp({ directives, feComponentsUrl, res })` in `src/utils/updateCsp.ts`:

1. Read existing `content-security-policy` response header, or assume `default-src 'self'`.
2. Parse into `directive -> values[]` by splitting on `;` and whitespace.
3. Required directives = those supplied (from components `meta.cspDirectives`) or, if none, `script-src`, `style-src`, `img-src`, `font-src` each set to the components service URL (`componentApiConfig.url`).
4. For an existing directive append missing values; for a new directive create it as `'self'` plus the values.
5. Write the header back joined with `;`.

A legacy two-argument signature `updateCsp(feComponentsUrl, res)` is deprecated but retained. Because it mutates the header set earlier, it must run after helmet.

## Preview

`npm start` runs `preview/server.mts`, which renders `preview/client.njk` with mock users from `src/utils/testMocks.ts` (`?userType=prison` for a prison user, else external) so the templates and styles can be inspected. Run `npm run build` first because it reads `dist/assets/`.
