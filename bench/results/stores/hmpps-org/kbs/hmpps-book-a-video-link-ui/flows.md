---
title: Runtime flows
summary: Sequence diagrams for sign-in with role resolution, an authenticated API call using cached system tokens, and the court create-booking journey.
order: 30
sources:
  - server/middleware/setUpAuthentication.ts
  - server/services/userService.ts
  - server/data/restClient.ts
  - server/routes/journeys/bookAVideoLink/court/createRoutes.ts
---

# Runtime flows

## Sign-in and user resolution

```mermaid
sequenceDiagram
  participant b as Browser
  participant ui as UI
  participant auth as HMPPS Auth
  participant mua as Manage Users API
  b->>ui: GET /sign-in
  ui->>auth: redirect (oauth2)
  auth->>ui: GET /sign-in/callback
  ui->>ui: authorisationMiddleware checks role
  ui->>mua: GET /users/me (user token)
  ui->>mua: GET /externalusers/{userId}/groups (auth users only)
  ui->>ui: derive isCourtUser, isProbationUser, isAdminUser
  ui->>b: render or redirect to user-preferences
```

`/sign-out` destroys the session and redirects to HMPPS Auth `/sign-out`.

## Calling a downstream API

```mermaid
sequenceDiagram
  participant h as Service
  participant rc as RestClient
  participant ts as TokenStore
  participant auth as HMPPS Auth
  participant api as Book A Video Link API
  h->>rc: get or post(path, user)
  rc->>ts: getToken(username)
  alt cache miss
    rc->>auth: POST /oauth/token client_credentials with username
    rc->>ts: setToken(username, token, expires_in - 60)
  end
  rc->>api: request with bearer system token
  api-->>rc: body
```

GET/DELETE retry twice on error; POST/PUT/PATCH only retry if `retry: true` is passed.

## Court creates a booking

```mermaid
sequenceDiagram
  participant b as Browser
  participant ui as UI
  participant pos as Prisoner Offender Search API
  participant api as Book A Video Link API
  b->>ui: prisoner search then pick prisoner
  ui->>pos: attribute-search
  b->>ui: POST create/{journeyId}/{prisonerNumber}/video-link-booking
  ui->>api: POST /availability
  b->>ui: select-rooms, check-booking
  ui->>api: POST /video-link-booking
  api-->>ui: booking id
  ui->>b: redirect confirmation/{bookingId}
```

When no rooms fit, the user lands on `not-available` (and optionally `select-alternative-rooms`). Exact availability calls per step are in `server/services/courtBookingService.ts`.
