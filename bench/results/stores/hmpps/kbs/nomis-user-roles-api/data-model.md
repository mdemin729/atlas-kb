---
title: Data model
summary: The NOMIS tables nomis-user-roles-api maps (staff, user accounts, caseloads, roles, local admin authorities, DBA_USERS), their keys and relationships, with an ER diagram and special constants.
order: 90
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa
  - src/main/resources/db/migration
---

# Data model

All entities in `src/main/kotlin/.../jpa/` map **existing NOMIS tables**. The service owns none of them. The Flyway scripts in `src/main/resources/db/migration` recreate them only for H2 (see [NOMIS database access](components/nomis-database-access.md)).

## ER diagram

```mermaid
erDiagram
  STAFF_MEMBERS ||--o{ STAFF_USER_ACCOUNTS : "owns (max 1 GENERAL, 1 ADMIN)"
  STAFF_MEMBERS ||--o{ INTERNET_ADDRESSES : "emails (OWNER_ID)"
  STAFF_MEMBERS ||--o{ STAFF_LOCATION_ROLES : "job classification"
  STAFF_USER_ACCOUNTS ||--|| DBA_USERS : "secondary table (USERNAME)"
  STAFF_USER_ACCOUNTS }o--o| CASELOADS : "WORKING_CASELOAD_ID"
  STAFF_USER_ACCOUNTS ||--o{ USER_ACCESSIBLE_CASELOADS : "has access"
  CASELOADS ||--o{ USER_ACCESSIBLE_CASELOADS : ""
  USER_ACCESSIBLE_CASELOADS ||--o{ USER_CASELOAD_ROLES : "roles at caseload"
  OMS_ROLES ||--o{ USER_CASELOAD_ROLES : ""
  OMS_ROLES }o--o| OMS_ROLES : "PARENT_ROLE_CODE"
  LOCAL_ADMIN_AUTHORITIES ||--o{ LAA_CASELOADS : "covers caseloads"
  CASELOADS ||--o{ LAA_CASELOADS : ""
  LOCAL_ADMIN_AUTHORITIES ||--o{ LAA_GENERAL_USERS : "members"
  LOCAL_ADMIN_AUTHORITIES ||--o{ LAA_ADMINISTRATORS : "administrators (LSAs)"
  LOCAL_ADMIN_AUTHORITIES ||--o{ LAA_GRANTED_ROLES : "grantable roles"
  OMS_ROLES ||--o{ LAA_GRANTED_ROLES : ""
  STAFF_USER_ACCOUNTS ||--o{ LAA_GENERAL_USERS : ""
  STAFF_USER_ACCOUNTS ||--o{ LAA_ADMINISTRATORS : ""
```

## Entity inventory

| Entity (`jpa/`) | Table | Key | Notes |
|---|---|---|---|
| `Staff` | `STAFF_MEMBERS` | `STAFF_ID` (seq `STAFF_ID`) | `FIRST_NAME`, `LAST_NAME` (upper-case), `STATUS` (`ACTIVE`/`INACT`) |
| `UserPersonDetail` | `STAFF_USER_ACCOUNTS` + `DBA_USERS` | `USERNAME` | `STAFF_USER_TYPE` (`GENERAL`/`ADMIN`), `WORKING_CASELOAD_ID`, `ID_SOURCE` (default `USER`), `LAST_LOGON_DATE`. Unique `(STAFF_ID, STAFF_USER_TYPE)` in the H2 DDL |
| `AccountDetail` (embedded) | `DBA_USERS` | `USERNAME` | `ACCOUNT_STATUS`, `PROFILE`, `expiry_date` |
| `UserPassword` | `SYS.USER$` | `NAME` | `SPARE4` = password hash (read only) |
| `EmailAddress` | `INTERNET_ADDRESSES` | `INTERNET_ADDRESS_ID` (seq) | `OWNER_CLASS='STF'`, `INTERNET_ADDRESS_CLASS='EMAIL'`, `OWNER_ID` = staff |
| `Caseload` | `CASELOADS` | `CASELOAD_ID` | `DESCRIPTION`, `ACTIVE_FLAG`, `CASELOAD_FUNCTION` (`GENERAL`/`ADMIN`), `CASELOAD_TYPE` (`INST`/`APP`) |
| `UserCaseload` | `USER_ACCESSIBLE_CASELOADS` | `(CASELOAD_ID, USERNAME)` | `START_DATE` |
| `UserCaseloadRole` | `USER_CASELOAD_ROLES` | `(ROLE_ID, USERNAME, CASELOAD_ID)` | the role assignment itself |
| `Role` | `OMS_ROLES` | `ROLE_ID` (seq `ROLE_ID`); `ROLE_CODE` unique | `ROLE_TYPE`, `ROLE_FUNCTION`, `PARENT_ROLE_CODE`, see [Roles](components/roles.md) |
| `UserGroup` | `LOCAL_ADMIN_AUTHORITIES` | `LOCAL_AUTHORITY_CODE` | `DESCRIPTION`, `LOCAL_AUTHORITY_CATEGORY`, `ACTIVE_FLAG`, `EXPIRY_DATE` |
| `GroupCaseload` | `LAA_CASELOADS` | `(CASELOAD_ID, LOCAL_AUTHORITY_CODE)` | which caseloads a group covers |
| `UserGroupMember` | `LAA_GENERAL_USERS` | `(LOCAL_AUTHORITY_CODE, USERNAME)` | `ACTIVE_FLAG`, `START_DATE`, `EXPIRY_DATE`; general users in the group |
| `UserGroupAdministrator` | `LAA_ADMINISTRATORS` | `(LOCAL_AUTHORITY_CODE, USERNAME)` | the LSAs of the group; `active` flag |
| `RoleCaseload` | `LAA_GRANTED_ROLES` | `(ROLE_ID, LOCAL_AUTHORITY_CODE)` | roles grantable via a group (mapped on `Role.allowedCaseloads`, filtered to `NWEB`) |
| `StaffLocationRole` | `STAFF_LOCATION_ROLES` | `(CAL_AGY_LOC_ID, SAC_STAFF_ID, ROLE, POSITION, FROM_DATE)` | `TO_DATE`, `SCHEDULE_TYPE`, `HOURS_PER_WEEK`; see [Staff job classification](components/staff-job-classification.md) |
| `ReferenceData` | `REFERENCE_CODES` | `(DOMAIN, CODE)` | `@Immutable`; domains used: `STAFF_ROLE`, `STAFF_POS`, `SCHEDULE_TYP` |
| `UserAndEmail` | (native query projection) | `username` | result of `UserAndEmailRepository.findUsersAndEmails` |

## Special values

| Constant | Value | Meaning | Defined in |
|---|---|---|---|
| `DPS_CASELOAD` | `NWEB` | pseudo-caseload holding DPS (APP-type) roles | `jpa/Caseload.kt:15` |
| `CENTRAL_ADMIN_CASELOAD` | `CADM_I` | default caseload for admin accounts | `jpa/Caseload.kt:16` |
| `Caseload.GENERAL_CASELOAD` / `INSTITUTION_CASELOAD` | `GENERAL` / `INST` | filter for `GET /reference-data/caseloads` (active prisons) | `jpa/Caseload.kt:56` |
| `AccountProfile` | `TAG_GENERAL`, `TAG_ADMIN` | Oracle profile set when the schema user is created | `jpa/AccountProfile.kt` |
| `AccountStatus` | `OPEN`, `EXPIRED`, `EXPIRED(GRACE)`, `LOCKED(TIMED)`, `LOCKED`, `EXPIRED & LOCKED`, … | `DBA_USERS.ACCOUNT_STATUS` strings | `jpa/AccountStatus.kt` |

## Relationship rules enforced in code

- A role can only be added to a user caseload whose `CASELOAD_TYPE` equals the role's `ROLE_TYPE` (`UserCaseload.addRole`).
- Adding a non-`NWEB` caseload to a GENERAL user also creates or reactivates their `LAA_GENERAL_USERS` membership in each group linked to that caseload. Removing the caseload deactivates the membership (`UserPersonDetail.addCaseload` / `removeCaseload`).
- A local-admin account gets `LAA_ADMINISTRATORS` rows for every group linked to the chosen `localAdminGroup` caseload (`UserPersonDetail.addToAdminUserGroup`).
- Cascades: deleting a `UserPersonDetail` cascades to caseloads, roles, memberships and administrator rows, and `Staff` is `CascadeType.ALL` from the account side. Whether `deleteUser` therefore also deletes the staff row when it is the last account depends on Hibernate's cascade of a `@ManyToOne` with `CascadeType.ALL`. This page does not determine that outcome; check the integration tests.
