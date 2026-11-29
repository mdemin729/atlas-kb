---
title: Glossary
summary: NOMIS/DPS domain terms used in nomis-user-roles-api: caseload, NWEB, CADM_I, DPS vs NOMIS role, LSA and local admin authority, general vs admin account, NURA events, oms_utils.
order: 120
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/Caseload.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/UserGroup.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/Role.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/UsageType.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/AccountStatus.kt
---

# Glossary

| Term | Meaning in this codebase |
|---|---|
| **NOMIS** | The legacy National Offender Management Information System, an Oracle database plus forms application used in prisons. This service reads and writes its user/role tables directly. |
| **DPS** | Digital Prison Services, the newer HMPPS web applications. Their permissions are "DPS roles". |
| **HMPPS Auth** | The HMPPS OAuth2 server (`sign-in*.hmpps.service.justice.gov.uk/auth`) that issues the JWTs this API accepts. |
| **Staff member** | A person (`STAFF_MEMBERS`, `staffId`). Can own a general and an admin account. |
| **User / account** | A NOMIS login (`STAFF_USER_ACCOUNTS`, `username`). It is also an Oracle database user (`DBA_USERS`). |
| **General account** | `UsageType.GENERAL`: the normal working account, with a prison as its default caseload. |
| **Admin account** | `UsageType.ADMIN`: an administrative account, defaulting to caseload `CADM_I`, Oracle profile `TAG_ADMIN`. |
| **Caseload** | A set of prisoners/locations a user can work with, usually a prison (agency) such as `MDI` or `LEI` (`CASELOADS`). Type `INST` for institutions, `APP` for application caseloads. |
| **Active / working / default caseload** | The caseload a user currently has selected (`WORKING_CASELOAD_ID`); API field `activeCaseload`. |
| **NWEB** | `DPS_CASELOAD`: pseudo-caseload where DPS roles are attached. Hidden from `GET /me/caseloads`. |
| **CADM_I** | `CENTRAL_ADMIN_CASELOAD`: the central administration caseload given to admin accounts. |
| **Role** | Row in `OMS_ROLES`, identified by `ROLE_CODE`. |
| **DPS role** | Role with `ROLE_TYPE = APP`, held at `NWEB`. Query param `accessRoles`. |
| **NOMIS role** | Role held at a prison caseload (for example type `INST`, numeric codes such as `201`). Query param `nomisRole`. |
| **Admin role only** | Role with `ROLE_FUNCTION = ADMIN`; only central administrators allocate these (`admin-roles` filter). |
| **Local admin authority / user group** | `LOCAL_ADMIN_AUTHORITIES` (`UserGroup`). Groups prisons (`LAA_CASELOADS`), general users (`LAA_GENERAL_USERS`), administrators (`LAA_ADMINISTRATORS`) and grantable roles (`LAA_GRANTED_ROLES`). |
| **LSA** | Local System Administrator: an admin account that is an active administrator of a user group. It can manage only users in its groups. Query param `showOnlyLSAs`. |
| **Central admin** | Caller holding `ROLE_MAINTAIN_ACCESS_ROLES_ADMIN`; sees all users. |
| **Account status** | Oracle `DBA_USERS.ACCOUNT_STATUS` such as `OPEN`, `EXPIRED`, `EXPIRED(GRACE)`, `LOCKED`, `LOCKED(TIMED)`. "Active" means not locked and not expired (grace period counts as active). |
| **oms_utils** | NOMIS PL/SQL package used to create, drop, lock, unlock and change the password of Oracle users and to record logons. It is emulated on H2 by `db/H2OmsUtils.kt`. |
| **Job classification / staff location role** | `STAFF_LOCATION_ROLES`: a staff member's role, position, schedule and hours at an agency. |
| **NURA** | Abbreviation of NOMIS User Roles API. Prefix of Application Insights custom events, such as `NURA-add-role-to-user`. |
| **Role reassignment** | `POST /users/reassign-roles`: bulk-grant DPS roles to users holding given NOMIS roles at given prisons, optionally removing those NOMIS roles. |
