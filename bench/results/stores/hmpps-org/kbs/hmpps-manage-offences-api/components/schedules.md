---
title: Schedules and offence classification
summary: How schedules, schedule parts and offence mappings work, including DRAFT/LIVE status, PCSC and SDS exclusion lists, TORERA codes and the roles guarding maintenance endpoints.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/resource/ScheduleController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/service/ScheduleVisibilityService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/entity/Schedule.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/entity/OffenceScheduleMapping.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/config/CacheConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/resource/AdminController.kt
---

# Schedules and offence classification

A **schedule** (`entity/Schedule.kt`: `act`, `code`, `url`, `status`) is a legislative list of offences. A schedule has **parts** (`SchedulePart`), and `OffenceScheduleMapping` links an `Offence` to a part with optional `lineReference`, `legislationText`, `paragraphNumber`, `paragraphTitle`. Schedule data (e.g. Schedule 15, Schedule 3, PCSC schedules, Schedule 19ZA) was seeded largely through Flyway migrations (`V11`, `V17`..`V24`, `V33`..`V41`, `V49`..`V53`).

## Maintenance

`ScheduleController` write endpoints require `ROLE_UPDATE_OFFENCE_SCHEDULES`: create, update (act and code only changeable while DRAFT), add part, delete part (only if it has no linked offences), link and unlink offences. Linking an offence also links its child (inchoate) offences, and vice versa for unlinking. Link/unlink are also propagated to NOMIS through prison-api (`/api/offences/link-to-schedule`, `/unlink-from-schedule`).

## Draft visibility

`ScheduleStatus` (migration `V75__schedule_status.sql`) has `DRAFT` and `LIVE`; the entity default is `LIVE`, and the admin endpoint description says new schedules are created as DRAFT. `PUT /admin/schedule/{scheduleId}/status` (`ROLE_MANAGE_OFFENCES_ADMIN`) publishes. `ScheduleVisibilityService.canViewDrafts()` checks for `ROLE_MANAGE_OFFENCES_ADMIN` in the security context; others do not see DRAFT schedules (`OffenceService` filters mappings with `visibleMappings`).

## Classification endpoints

| Endpoint | Purpose |
|---|---|
| `/schedule/pcsc-indicators`, `/schedule/pcsc-lists` | Whether offence codes are on the four PCSC lists |
| `/schedule/sds-early-release-exclusions`, `/sds-early-release-exclusion-lists` | SDS40 early-release exclusion categories (sexual, violent, domestic abuse, national security, terrorism) |
| `/schedule/sds-offence-details` | PCSC markers plus exclusions combined |
| `/schedule/progression-model-exclusion-lists` | Rape and serious sexual offences against a child |
| `/schedule/torera-offence-codes`, `/torera-offence-codes-by-schedule-part` | Schedule 19ZA offences by part |

The list-returning endpoints are `@Cacheable` in-memory caches (`pcscLists`, `sdsEarlyReleaseExclusionLists`, `progressionModelExclusionLists`, `toreraOffenceCodes`, `schedule19ZaOffences`) and are evicted every 2 hours, so edits can take up to that long to appear per pod. The `T3_OFFENCE_EXCLUSIONS` feature toggle exists for exclusion logic (`V62__T3_exclusion_feature_flag.sql`); where it is read was not traced.

## Security note

`GET /schedule/**` is `permitAll` in `config/ResourceServerConfiguration.kt`; the `@PreAuthorize` annotations still protect the write verbs. See [Interfaces](../interfaces.md).
