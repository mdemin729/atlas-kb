---
title: Glossary
summary: HMPPS and project terms used in this codebase - auth sources, DPS/NOMIS/Delius, admin types (DPS_ADM, DPS_LSA), caseloads, CRS groups, allowlist, bulk job statuses.
order: 90
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/model/AuthSource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/model/AdminType.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/model/PrisonUserRole.kt
  - doc/architecture/decisions/0002-spilt-auth-and-prison-api.md
  - helm_deploy/hmpps-manage-users-api/values.yaml
---

# Glossary

| Term | Meaning in this repository |
|---|---|
| HMPPS | His Majesty's Prison and Probation Service, the owning organisation |
| HMPPS Auth | The HMPPS OAuth2/OIDC sign-in service. It issues the JWTs this API accepts, issues client-credentials tokens, holds Azure user records, the user allowlist and a copy of every user who has logged in |
| Auth source (`AuthSource`) | Where a user's identity lives: `auth` (external users), `nomis` (DPS/prison staff), `delius` (probation), `azuread` (Microsoft Entra/Azure AD), `none` |
| External user | A non-NOMIS, non-Delius account (`auth` source), e.g. contractors and partner agencies, held by `hmpps-external-users-api` |
| NOMIS | The prison case-management system. Its user accounts, roles and caseloads are managed through `nomis-user-roles-api` |
| DPS | Digital Prison Services, the web front ends for prison staff. "DPS user" = NOMIS user; `AuthSource.nomis` has the description "DPS" |
| Delius | The probation case-management system. Users are read from `hmpps-auth-and-delius` and their Delius role codes are mapped to HMPPS roles |
| Delius role mapping | `delius.roles.mappings` / `DELIUS_ROLES_MAPPINGS_<CODE>`. Maps a Delius business-transaction code (e.g. `CTRBT001`) to a list of `ROLE_*` authorities |
| Caseload | A NOMIS establishment or group a user can work in. The user's "active"/default caseload is set via `PUT /users/me/activeCaseLoad` |
| `NWEB` (`DPS_CASELOAD`) | The NOMIS caseload that DPS roles are assigned against. Bulk jobs use it |
| `UserType` `DPS_ADM` / `DPS_GEN` / `DPS_LSA` | Kinds of NOMIS account to create: central admin, general user, local system administrator |
| `AdminType` | Who can administer a role: `DPS_ADM` (central admin), `DPS_LSA` (local system admin), `EXT_ADM` (external admin), `IMS_HIDDEN`. A role with `DPS_ADM`/`DPS_LSA` also exists in NOMIS |
| LSA | Local System Administrator. Can manage only the `GENERAL` accounts it administers (`administered-by`) |
| Linked account | A new admin, LSA or general NOMIS account created alongside an existing one (`/linkedprisonusers/*`) |
| Group / child group | External-user organisational groups, used to scope group managers (`ROLE_AUTH_GROUP_MANAGER`) |
| CRS group | A subset of external-user groups (`/groups/subset/crs`, `/externalusers/crsgroup/{code}`) visible to `ROLE_CONTRACT_MANAGER_VIEW_GROUP`. The repository does not expand "CRS" (in HMPPS it usually means Commissioned Rehabilitative Services) |
| PECS | Group-code prefix. Users in a `PECS*` group get the `book-a-secure-move-ui` support contact in their emails (`service/external/UserService.kt:120`), which suggests prisoner-escort users |
| Allowlist | HMPPS Auth's user access allowlist, managed through `/users/allowlist` (`ROLE_MANAGE_USER_ALLOW_LIST`) |
| Email domain | Allowed email domains for external/DPS users, held by external-users (`/email-domains`, `/validate/email-domain`) |
| IMS_USER | The role checked by `POST /users/has-role` |
| Bulk job | A CSV-driven job that adds roles to many NOMIS users. Job statuses `PENDING`/`COMPLETE`; item statuses `CREATED`, `CLAIMED`, `PUBLISHED`, `STARTED`, `SUCCESS`, `ERROR` |
| Jira reference | Required ticket reference recorded on every bulk job and in its audit events |
| Service token / user token / system token | Outbound auth modes: client credentials, the caller's forwarded JWT, or client credentials used outside a request (see [Upstream adapters](components/upstream-adapters.md)) |
| Notification banner | Configurable message text for UI pages `ROLES`, `DPSMENU`, `EMPTY` (`BANNER_*` env vars) |
