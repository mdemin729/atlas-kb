---
title: Runtime flows
summary: Sequence diagrams for the cell move, cell swap and reception move submissions and for per-request authentication and token acquisition.
order: 40
sources:
  - server/app.ts
  - server/routes/cellMoveRouter.ts
  - server/routes/receptionMoveRouter.ts
  - server/controllers/cellMove/confirmCellMove.ts
  - server/controllers/cellMove/confirmReceptionMove.ts
  - server/middleware/populateClientToken.ts
---

# Runtime flows

## Request authentication and token

```mermaid
sequenceDiagram
  participant b as Browser
  participant app as Express app
  participant redis as Redis
  participant auth as HMPPS Auth
  b->>app: GET any page
  app->>app: session and passport, auditPageView
  app->>app: authorisationMiddleware requires ROLE_CELL_MOVE
  alt no user token
    app-->>b: redirect /sign-in
  else role missing
    app-->>b: redirect /authError
  end
  app->>redis: get token for username
  alt cache miss
    app->>auth: POST /oauth/token client_credentials plus username
    app->>redis: store with TTL expires_in minus 60
  end
  app->>app: res.locals.systemClientToken set
```

## Cell move (happy path and errors)

Journey: `search-for-cell` → `select-cell` → `consider-risks` → `confirm-cell-move` → POST → `confirmation` (`server/routes/cellMoveRouter.ts`).

```mermaid
sequenceDiagram
  participant b as Browser
  participant c as confirmCellMove controller
  participant ps as prisoner-search
  participant loc as locations-inside-prison-api
  participant api as hmpps-change-someones-cell-api
  participant ga as Google Analytics
  b->>c: POST confirm-cell-move with cellId, reason, comment
  c->>c: validate reason and comment length 7 to 4000
  c->>ps: get prisoner for prisonId
  c->>loc: GET /locations/key or id for cell key
  c->>api: POST /cell-movements
  alt 400
    c-->>b: redirect cell-not-available
  else 423
    c-->>b: redirect back with P-Nomis open error
  else success
    c->>ga: cell_move event (errors ignored)
    c-->>b: redirect confirmation
  end
```

Validation failures flash `errors` and `formValues` and redirect back to the form. A `cellId` of `C-SWAP` skips validation and instead calls `POST /cell-movements/cell-swap`, which has no reason or comment, then redirects to `space-created`; it handles 423 only (`confirmCellMove.ts:128`).

## Reception move

`consider-risks-reception` → `confirm-reception-move` → POST → `confirmation`, with `reception-full` shown when there is no space. Reception occupancy (`hasSpace`, roll) comes from `GET /location-occupancy/reception/{prisonId}`; the roll's alerts come from alerts-api. The POST calls the same `moveToCell`, with the reception location key as destination (`server/controllers/cellMove/confirmReceptionMove.ts`).

## Analytics side effect

After any successful move the controller sends a GA `cell_move` event (`agency_id`, `cell_type`: single or multi occupancy, or `C-SWAP`) and an App Insights `CELL_MOVE_EVENT` through `MetricsService` (`server/data/metricsEvent.ts`).
