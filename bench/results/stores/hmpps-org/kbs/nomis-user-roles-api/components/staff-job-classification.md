---
title: Staff job classification
summary: How PUT /agency/{agencyId}/staff-members/{staffId}/staff-role/{staffRole} creates or updates STAFF_LOCATION_ROLES rows, validates against REFERENCE_CODES and expires older entries.
order: 70
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/resource/StaffMemberResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/service/StaffMemberService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/StaffLocationRole.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/ReferenceData.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/data/JobClassificationRequest.kt
  - src/main/resources/db/migration/V4_0__reference_codes_and_staff_location_role.sql
---

# Staff job classification

NOMIS records what job a staff member does at an agency (prison) in `STAFF_LOCATION_ROLES`. Examples are a prison officer (`position` such as `PO`), working full time (`scheduleType` `FT`), for a given number of hours, in a given staff role, from a date. This is separate from the user-account roles in `OMS_ROLES`.

## Endpoint

`PUT /agency/{agencyId}/staff-members/{staffId}/staff-role/{staffRole}` requires `ROLE_NOMIS_MANAGE_USERS__STAFF_MEMBERS__RW` (`resource/StaffMemberResource.kt:57`). Body `JobClassificationRequest`:

| Field | Validation |
|---|---|
| `position` | not blank; must exist in `REFERENCE_CODES` domain `STAFF_POS` |
| `scheduleType` | not blank; domain `SCHEDULE_TYP` |
| `hoursPerWeek` | ≥ 0, up to `nnnn.nn` |
| `fromDate` | today or in the past |
| `toDate` | optional; today or in the past |

The `staffRole` path value must exist in domain `STAFF_ROLE`. The response is a `StaffJobClassification` (`agencyId`, `staffId`, `role`, `position`, `scheduleType`, `hoursPerWeek`, `fromDate`, `toDate`).

## Behaviour (`service/StaffMemberService.kt`)

1. **Staff validation**: the staff member must exist and have `STATUS='ACTIVE'` (otherwise 404, `StaffNotFoundException`). One of the staff member's user accounts must have `agencyId` as a caseload (otherwise 400 "Staff not at agency").
2. **Reference data**: the three codes are looked up in one `findAllByKeyIn` query. A missing code → 400 `ValidationException`.
3. **Upsert by full key** `(agencyId, staffId, role, position, fromDate)`:
   - If the row exists, `toDate`, `scheduleType` and `hoursPerWeek` are updated. `NURA-staff-location-role-updated` is emitted only if something changed.
   - If not, every existing row for the same agency, staff and role with an open `toDate` is **expired** (`toDate = today`). `NURA-staff-location-role-updated` is emitted for each existing row for that agency/staff/role, expired or not. Then the new row is inserted and `NURA-staff-location-role-created` is emitted.

`StaffLocationRole` uses a composite `@IdClass` (`StaffLocationRoleId`). The H2 schema for this table and `REFERENCE_CODES` comes from `V4_0__reference_codes_and_staff_location_role.sql`.
