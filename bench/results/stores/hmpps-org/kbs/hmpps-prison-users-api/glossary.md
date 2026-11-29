---
title: Glossary
summary: Domain terms used in hmpps-prison-users-api such as NOMIS, legacyStaffId, caseload, account type, administrator vs member caseload.
order: 70
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/prisonusersapi/data
  - src/main/resources/db/prison-users/V1_0__create_tables.sql
---

# Glossary

| Term | Meaning |
|---|---|
| NOMIS | Legacy prison system (C-NOMIS) that is the origin of user data being synced here |
| legacyStaffId | NOMIS staff id; unique key of `users`, path parameter of `/sync` and `/reconciliation`, and the key of the sync lock |
| User vs UserAccount | `User` is the person; `UserAccount` is a login (`username`) belonging to them. A user may have a GENERAL and an ADMIN account (`UsageType`) |
| Caseload | A prison or other organisational grouping staff are attached to; `caseloads` table. "General" caseloads are effectively prisons (`GET /reference-data/caseloads`) |
| Accessible caseload | Caseload an account may work in (`user_accessible_caseloads`); the active caseload must be one of them |
| Administration caseload | Caseload an account administers as local administrator (`user_caseload_administrators`) |
| Member caseload | Caseload a user belongs to, with start/expiry dates (`user_caseload_members`); used by `administered-by` checks |
| Local administrator (LSA) | User who manages users of their caseloads; see `UserAdministeredBy` |
| AccountStatus | NOMIS Oracle account state: OPEN, EXPIRED, LOCKED, combinations |
| UserStatus | Staff employment status: ACTIVE, CAREER, INACT, MAT, PAT, SAB, SICK, SUS |
| Domain event | JSON message on the shared HMPPS SNS topic (`domainevents`) |
| DPS | Digital Prison Services (product id `DPS017` in Helm values) |
| Envers | Hibernate audit library producing `*_audit` tables and `revinfo` |
