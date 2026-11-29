---
title: Glossary
summary: Definitions of HMPPS and project terms used in this codebase - DPS, NOMIS, LSA, caseload, external user, group manager, CRS, admin types, allow list, auth source.
order: 110
sources:
  - server/interfaces/hmppsUser.ts
  - server/interfaces/authRole.ts
  - server/presentation/userType.ts
  - server/presentation/roles.ts
  - server/services/menuService.ts
  - server/middleware/route/restrictedRolesMiddleware.ts
---

# Glossary

| Term | Meaning in this codebase |
|---|---|
| **HMPPS** | His Majesty's Prison and Probation Service. Owner of the service. |
| **HMPPS Auth** | The central OAuth2 sign-in service (`sign-in.hmpps.service.justice.gov.uk/auth`). All accounts managed here sign in through it. |
| **hmpps-manage-users-api** | The backend REST API that this UI calls for all data (`MANAGE_USERS_API_URL`). |
| **DPS** | Digital Prison Services, the prison staff web front end (`DPS_ENDPOINT_URL`, `digital.prison.service.justice.gov.uk`). A "DPS user" is a prison staff account. |
| **NOMIS** | The prison case-management system that holds DPS user accounts. Such users have `authSource: 'nomis'`, and their usernames are the `{userId}` in `/manage-dps-users/{userId}`. |
| **Auth source** | `nomis`, `delius`, `external` or `azuread`. Where a signed-in user's account lives (`server/interfaces/hmppsUser.ts`). |
| **External user** | An HMPPS Auth account for someone without a NOMIS or nDelius account. Identified by a UUID `userId`. |
| **nDelius / Delius** | The probation case-management system (`authSource: 'delius'`). Not managed by this UI. |
| **Caseload** | A prison or establishment (or other group) that a DPS user can work in. Users have a list of caseloads and one **active caseload**. |
| **Local admin group** | The caseload that a Local System Administrator administers. Called "default local admin group" when creating an LSA. |
| **LSA** | Local System Administrator. A prison-level administrator who holds `ROLE_MAINTAIN_ACCESS_ROLES`. They can manage users in their own establishments and assign `DPS_LSA` roles. |
| **Central admin** | A national DPS administrator who holds `ROLE_MAINTAIN_ACCESS_ROLES_ADMIN`. They can assign `DPS_ADM` roles, add caseloads and download reports. |
| **User type** (DPS) | `DPS_ADM` (Central Admin), `DPS_GEN` (General) or `DPS_LSA` (Local System Administrator). Chosen when creating an account (`server/presentation/userType.ts`). |
| **Linked account** | A second NOMIS account created for the same staff member, for example an admin account linked to an existing general account. Uses `/linkedprisonusers/{admin,general,lsa}`. |
| **Account type** `GENERAL` | The API's field on a DPS user record. LSAs can change the email only of `GENERAL` accounts they administer. |
| **Administered by** | Whether the signed-in LSA administers a given user (`GET /prisonusers/{username}/administered-by`). |
| **Admin type** (role) | Who may assign a role: `EXT_ADM` (external administrators), `DPS_LSA`, `DPS_ADM`. `IMS_HIDDEN` marks Intelligence Management Service roles that the UI never lets anyone remove (`server/presentation/roles.ts`). |
| **IMS** | Intelligence Management Service. To have an IMS role removed, someone must email `nisst@justice.gov.uk`. |
| **Restricted role** | A role shown without a remove button and with a removal message instead: either IMS, or centrally managed when viewed by a local admin (`restrictedRolesMiddleware.ts`). |
| **Group** / **child group** | A cohort of external users. Group managers (`ROLE_AUTH_GROUP_MANAGER`) administer the users in their groups. Child groups are sub-groups under a parent group code. |
| **Group manager** | An external-user administrator restricted to their own groups. Has no access to downloads or group create/rename/delete. |
| **CRS** | The repository does not spell out the acronym. "CRS groups" are a subset of groups (`/groups/subset/crs`) whose member lists contract managers (`ROLE_CONTRACT_MANAGER_VIEW_GROUP`) can download. |
| **Email domain** | An allowed domain for external user email addresses, maintained under `/email-domains`. |
| **Allow list** | The list of users allowed to access a non-production environment (stage/preprod), with an access period (`ONE_MONTH` … `NO_RESTRICTION`), a reason and an approver. `DIGITAL` users get unrestricted access. |
| **Bulk user role additions** | An API-side job that adds 1–N roles to every `userId` in an uploaded CSV. Tracked by its Jira reference. |
| **Jira reference** | The ticket id that every bulk role request must quote. Used as the audit subject (`JIRA_REFERENCE`). |
| **Notification banner** | An API-provided message shown on the menu (`DPSMENU`) or on the select-roles page (`ROLES`). |
| **Switch account** | A feature-switched flow that revokes the current token and restarts sign-in, so the user can pick another account. |
| **Audit event** | A record sent to the HMPPS audit SQS queue through `hmpps-audit-client`. Names are in `server/routes/audit.ts`. |
