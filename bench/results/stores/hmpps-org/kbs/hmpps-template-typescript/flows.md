---
title: Runtime flows
summary: Sequence diagrams for sign-in via HMPPS Auth and for the home page request that calls the Example API and records an audit event.
order: 40
sources:
  - server/middleware/setUpAuthentication.ts
  - server/routes/index.ts
  - server/data/exampleApiClient.ts
  - server/services/index.ts
---

# Runtime flows

## Sign-in (authorization code)

```mermaid
sequenceDiagram
  participant b as Browser
  participant app as Web app
  participant auth as HMPPS Auth
  participant tv as Token Verification API
  b->>app: GET / (no session)
  app->>app: save returnTo in session
  app-->>b: 302 /sign-in
  b->>app: GET /sign-in
  app-->>b: 302 auth /oauth/authorize
  b->>auth: login
  auth-->>b: 302 /sign-in/callback with code
  b->>app: GET /sign-in/callback
  app->>auth: POST /oauth/token (Basic client creds)
  auth-->>app: JWT with user_name and auth_source
  app->>tv: verify token
  app-->>b: 302 returnTo or /
```

The user object stored in the session is `{ token, username, authSource }` (`server/middleware/setUpAuthentication.ts`). `setUpCurrentUser` later derives name and roles from the JWT.

## Home page with downstream call and audit

```mermaid
sequenceDiagram
  participant b as Browser
  participant app as Routes
  participant audit as auditService
  participant sqs as Audit SQS queue
  participant ex as ExampleApiClient
  participant auth as HMPPS Auth
  participant api as Example API
  b->>app: GET /
  app->>audit: logPageView(EXAMPLE_PAGE)
  audit->>sqs: send message (if AUDIT_ENABLED)
  app->>ex: getCurrentTime()
  ex->>auth: system token (cached in Redis or memory)
  ex->>api: GET /example/time
  api-->>ex: time string
  app-->>b: render pages/index
```

`getCurrentTime` uses `asSystem()` (no username) from `@ministryofjustice/hmpps-rest-client`; the file documents `asUser(token)` and `asSystem(username)` alternatives. Tokens come from `AuthenticationClient` backed by `RedisTokenStore` when Redis is enabled.

## Audited search

`POST /perform-search` runs `auditSearchRequest` which, when `req.body.searchTerm` is a string, calls `logAuditEvent` with `what: SEARCH_OFFENDERS`, then redirects to `/`.
