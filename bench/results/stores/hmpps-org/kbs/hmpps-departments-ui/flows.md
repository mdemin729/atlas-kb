---
title: Runtime flows
summary: Sequence diagrams for sign-in via HMPPS Auth, serving the home page with an Example API call, and the audited search request.
order: 30
sources:
  - server/middleware/setUpAuthentication.ts
  - server/routes/index.ts
  - server/middleware/auditSearchRequest.ts
  - server/services/exampleService.ts
---

# Runtime flows

## Sign-in (authorization code)

```mermaid
sequenceDiagram
  participant b as Browser
  participant app as departments-ui
  participant auth as HMPPS Auth
  participant tv as Token Verification API
  b->>app: GET /
  app->>app: not authenticated, store returnTo
  app-->>b: redirect /sign-in
  b->>app: GET /sign-in
  app-->>b: redirect to auth oauth/authorize
  b->>auth: login
  auth-->>b: redirect /sign-in/callback with code
  b->>app: GET /sign-in/callback
  app->>auth: POST oauth/token with client credentials
  auth-->>app: JWT with user_name and auth_source
  app-->>b: redirect to returnTo or /
  b->>app: GET /
  app->>tv: verify token if enabled
  tv-->>app: ok
```

The OAuth strategy is in `server/middleware/setUpAuthentication.ts`. The user object stored in the session is `{ token, username, authSource }`. `authorisationMiddleware` decodes the JWT and reads `authorities`. It is registered with no required roles, so it only checks that a token exists. If roles are passed, a missing role redirects to `/authError`. The registered failure route is `/autherror`, so the casing differs.

## Home page

`GET /` calls `auditService.logPageView(Page.EXAMPLE_PAGE, { who, correlationId })`. It then calls `exampleService.getCurrentTime()`, which calls `ExampleApiClient.getCurrentTime()` and so `GET {EXAMPLE_API_URL}/example/time` with a system token. The system token comes from `AuthenticationClient` and is cached in Redis or in memory. The result is rendered in `pages/index`.

## Audited search

`POST /perform-search` runs `auditSearchRequest`. If `req.body.searchTerm` is a string, it calls `auditService.logAuditEvent` with `what: SEARCH_OFFENDERS`, `subjectType: 'SEARCH_TERM'`, and details `{ build: gitRef, userRoles }`. It then redirects to `/`. With `AUDIT_ENABLED=false` (the chart default) the client is configured as disabled, and no SQS message is sent. This is inferred from the `enabled` flag in `server/config.ts`. The client library's internals were not read.
