---
title: Glossary
summary: Domain terms used in the Book a Video Link UI - BVLS, court and probation users, grey release, DPS location, decorated rooms, journeys.
order: 50
sources:
  - README.md
  - server/enumeration/authorisedRoles.ts
  - server/services/userService.ts
---

# Glossary

| Term | Meaning |
|---|---|
| BVLS / BAVL | Book a Video Link Service; the product this UI fronts |
| Court user | External-account user in group `VIDEO_LINK_COURT_USER`; books court hearings |
| Probation user | External account in `VIDEO_LINK_PROBATION_USER` or nDelius account with role `BVLS_PROBATION`; books probation meetings |
| Admin user | External account with `ROLE_BVLS_ADMIN` (OPVCT admin and support teams) |
| nDelius / Delius | Probation case management system whose accounts sign in via HMPPS Auth |
| Grey release | Prison enabled for room configuration but closed to bookings (`FEATURE_GREY_RELEASE_PRISONS`) |
| Create / request / amend / cancel | The four booking modes (`insertJourneyModeContext`) |
| Journey | A multi-page flow with per-tab session state keyed by `journeyId` |
| DPS location id | Identifier of a prison room (`dpsLocationId`) used by `/room-admin/...` API calls |
| Decorated room | A prison location with video-link attributes and schedules added by BVLS |
| Room schedule | Time windows during which a room is reserved for particular courts/probation teams |
| OPVCT | Operational team that administers the service (as named in `authorisedRoles.ts`) |
