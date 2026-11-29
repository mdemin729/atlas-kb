---
title: Room availability component
summary: The /room-availability journey, its three feature-toggled implementations (daily, weekly, timeline) and how free and booked slots are computed from Book A Video Link video events.
order: 30
sources:
  - server/routes/journeys/roomAvailability/index.ts
  - server/routes/journeys/roomAvailability/handlers/weeklyAvailabilityHandler.ts
  - server/services/roomAvailabilityService.ts
  - server/data/bookAVideoLinkApiClient.ts
---
# Room availability component

Mounted at `/room-availability`. Only one handler is registered at `/` (GET and POST), chosen at startup in `server/routes/journeys/roomAvailability/index.ts`:

1. `FEATURE_TIMELINE_AVAILABILITY_CHECKER` → `TimelineAvailabilityHandler`
2. else `FEATURE_WORKING_WEEK_AVAILABILITY_CHECKER` → `WeeklyAvailabilityHandler`
3. else `DailyAvailabilityHandler`

`WeeklyAvailabilityHandler` also requires the user's active caseload to be in `FEATURE_AVAILABILITY_CHECKER_PRISONS` (comma separated), otherwise it renders the 404 page. It emits the telemetry event `get-weekly-room-availability-page`. `FEATURE_PRINT_VIEW_AVAILABILITY_CHECKER` is read in config; its use in templates was not checked.

## Data source

A single call: `POST /video-events/prison/{prisonId}/list-by-location` on Book A Video Link API with `startDate`/`endDate`, returning locations each with their events (`VideoEvents`, `LocationEvent`).

## RoomAvailabilityService

- `getRoomAvailability(prison, from, to, period, user)` returns `roomAvailability` (free slots per hour for the screen view, for session AM 8-12, PM 13-17 or ED 18-20) and `roomBookings` (booked slots and quarter-hour occupancy for hours 8-17, used by the print view), for each day in range.
- `getTimelineAvailability(prison, date, period, user)` maps events to percentage left/width positions within a session (Morning 8-13, Afternoon 13-18, Evening 18-23), stacks overlapping events into tracks (56px per track plus offsets) and derives free/booked slot blocks from minute coverage.
- Helpers live in `server/utils/timeSlotUtils.ts` (`calculateFreeTimeSlots`, `generateHourlySlots`).

## Weekly behaviour

Weekend dates roll to the next Monday; the week spans Monday-Friday; the POST validates `date` (valid, non-empty, weekday via `IsWeekDay`) and `period`, then redirects to `room-availability?date=&period=`.
