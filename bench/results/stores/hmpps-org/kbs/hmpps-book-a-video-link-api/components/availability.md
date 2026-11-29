---
title: Availability and scheduling
summary: How the service finds free video rooms and alternative times using local bookings, room schedules and Activities & Appointments data.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/service/locations/availability
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/resource/AvailabilityController.kt
  - src/main/resources/application.yml
---

# Availability and scheduling

Package `src/main/kotlin/.../service/locations/availability/`, exposed by `AvailabilityController` (`POST /availability`, `/availability/by-time-slot`, `/availability/by-date-and-time`).

## Classes

| Class | Role |
|---|---|
| `AvailabilityService` | Entry point; `isAvailable(CreateVideoBookingRequest)` and `isAvailable(videoBookingId, AmendVideoBookingRequest)` are used by `BookingFacade` to reject overlapping bookings. |
| `AvailabilityFinderService` | Searches for available locations and times. |
| `AvailabilityOptionsGenerator` | Generates up to `video-link-booking.options.max-alternatives` (3) alternative slots between `day-start` 10:00 and `day-end` 17:00 in `step` PT15M steps (`application.yml`). |
| `BookedLocationsService`, `ExternalAppointmentsService` | Existing use of rooms: local bookings plus appointments fetched from Activities & Appointments. |
| `LocationAvailabilityService`, `LocationAttributesAvailableService` | Applies per-room attributes and `LocationSchedule` rules (room usage by court/probation, day of week and time window). |
| `TimeSlotAvailabilityService`, `DateTimeAvailabilityService` | Variants of the search for time slot (`TimeSlot` model) and exact date/time requests. |

## Behaviour notes

- Candidate rooms come from Locations Inside Prison (`LocationsInsidePrisonClient`, non-residential locations for a service type) and are combined with the local `location_attribute` and `location_schedule` tables, see [data model](../data-model.md).
- Prison users creating or amending bookings skip the availability requirement (`BookingFacade`), because they can create appointments in the room directly.
- Appointment start dates are limited by `applications.max-appointment-start-date-from-today: 1826` days.
- The exact room-selection algorithm inside each service was not traced line by line; consult the classes for specifics.
