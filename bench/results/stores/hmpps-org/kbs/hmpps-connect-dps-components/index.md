---
title: hmpps-connect-dps-components
summary: npm library of Express middleware that injects the shared DPS header and footer (with fallbacks, CSP updates and caseload/allocation data) into HMPPS web apps.
order: 0
sources:
  - README.md
  - package.json
  - src/index.ts
---

# hmpps-connect-dps-components

`@ministryofjustice/hmpps-connect-dps-components` is a Node.js client library for DPS (Digital Prison Services) web applications. Its main middleware, `getFrontendComponents`, calls the micro frontend components service (Component API) with the user's token. It puts the returned header and footer HTML, plus CSS and JS includes, into `res.locals.feComponents`. If the call fails, it renders local fallback components instead.

Two optional middleware populate `res.locals.user` with caseload and allocation job responsibility data. They reuse the components service's shared data, cache it in `req.session`, and fall back to Prison API and Allocations API. The library also updates the response Content-Security-Policy so the browser can load assets from the components origin.

It is written in TypeScript, bundled with Rollup (CJS and ESM), and depends on Express, Nunjucks, `@ministryofjustice/hmpps-rest-client` and `govuk-frontend`. It is published to npm from GitHub releases. It targets apps built from `hmpps-template-typescript` and ships an installer, `npx @ministryofjustice/hmpps-connect-dps-components`.

```mermaid
flowchart LR
  app["Host DPS app<br/>(Express + Nunjucks)"] --> lib["hmpps-connect-dps-components"]
  lib --> comp["Component API"]
  lib --> prison["Prison API"]
  lib --> alloc["Allocations API"]
```

## Pages

- [Architecture](architecture.md): context, modules, design decisions and directory layout.
- [Interfaces](interfaces.md): exported package, CLI and the external APIs and packages consumed.
- [Middleware and services](components/middleware-and-services.md): behaviour, options and session caching of the three middleware and REST clients.
- [Fallbacks and CSP](components/fallbacks-and-csp.md): fallback templates, Content-Security-Policy merging and the preview server.
- [Runtime flows](flows.md): sequence diagrams for the normal, fallback and caseload/allocation paths.
- [Development](development.md): build, test, CI, installer and publishing process.
