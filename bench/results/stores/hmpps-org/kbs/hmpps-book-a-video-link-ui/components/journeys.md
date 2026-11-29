---
title: Journeys and handlers
summary: The user-facing journeys (prisoner search, court and probation booking, view bookings, admin, preferences), their URL structure, session state and role gating.
order: 20
sources:
  - server/routes/index.ts
  - server/routes/journeys/bookAVideoLink/court/index.ts
  - server/routes/journeys/bookAVideoLink/court/createRoutes.ts
  - server/routes/journeys/bookAVideoLink/probation/createRoutes.ts
  - server/routes/journeys/viewBooking/routes.ts
  - server/routes/journeys/admin/index.ts
---

# Journeys and handlers

All pages are `PageHandler` classes under `server/routes/journeys/**/handlers`, each with a sibling `.test.ts`.

## Court booking (`/court/booking`)

`server/routes/journeys/bookAVideoLink/court/index.ts` requires `isCourtUser`, then mounts four modes, each with `insertJourneyModeContext(mode)` and a generated `journeyId`:

| Path | Routes file | Notes |
|---|---|---|
| `/create/:journeyId/:prisonerNumber/video-link-booking...` | `createRoutes.ts` | `BookingDetailsHandler` (entry), `select-rooms`, optional `select-alternative-rooms` (only if `FEATURE_SELECT_ALTERNATIVE_ROOMS`), `not-available`, `check-booking`, `confirmation/:bookingId` |
| `/request/:journeyId/...` | `requestRoutes.ts` | Request (not direct booking) flow; ends in `bookingRequestedHandler` |
| `/amend/:bookingId/:journeyId/...` | `amendRoutes.ts` | `initialiseJourney` loads the existing booking into session |
| `/cancel/:bookingId/:journeyId/...` | `cancelRoutes.ts` | `confirmCancelHandler`, `bookingCancelledHandler` |

Session key: `req.session.journey.bookACourtHearing`; routes after booking details redirect to `/` if it is missing. `validatePrisonerNumber` guards every `:prisonerNumber` route.

## Probation booking (`/probation/booking`)

Same shape (`create`, `request`, `amend`, `cancel`) with session key `bookAProbationMeeting`. The create flow is booking details → `availability` (`BookingAvailabilityHandler`) → `check-booking` → `confirmation/:bookingId`. There is no room-selection step; probation users pick a time slot and the API allocates.

## Prisoner search (`/court|probation/prisoner-search`)

`/search`, `/results`, `/prisoner-not-listed`. Session key `prisonerSearch`. Uses `PrisonerService` (Prisoner Offender Search API) and `PrisonService` (list of enabled prisons).

## View bookings (`/court|probation/view-booking`)

`/` (multi-date list with search/pagination), `/print-bookings`, `/download-csv` (implementation not inspected), `/:bookingId`. Uses the paginated and unpaginated schedule endpoints of the Book A Video Link API.

## Admin (`/admin`)

Only `isAdminUser`. Handlers: CSV extract by booking date / hearing date / prison room configuration (streamed from the API via `pipeFileStream`), prison list, locations, room view, add/edit/delete room schedule, view/edit prison details.

## User preferences

`/court/user-preferences` and `/probation/user-preferences` let a user choose which courts or probation teams they act for (stored in the API, see `CourtsService`/`ProbationTeamsService`). Until preferences exist, every other route redirects here.

## Cross-cutting behaviour

- Every GET writes an audit page-view event (`logPageViewMiddleware`) via `@ministryofjustice/hmpps-audit-client`.
- `TelemetryService` sends custom events to Application Insights (used in prisoner search, not-available and alternative-room handlers).
- Prison availability for each user type is shaped by `FEATURE_*_PRISONS` toggles; see [Development](../development.md).
