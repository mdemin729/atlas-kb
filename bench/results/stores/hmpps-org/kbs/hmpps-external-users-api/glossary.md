---
title: Glossary
summary: Meaning of HMPPS and project terms used in this API - external/auth user, auth source, group manager, child group, assignable vs automatic roles, admin types, CRS groups, IMS, plus the telemetry event names.
order: 70
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/security/AuthSource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/RoleService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/CRSGroupCheck.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/UserRoleService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/UserGroupService.kt
---

# Glossary

| Term | Meaning |
|---|---|
| **HMPPS** | His Majesty's Prison and Probation Service. The repository belongs to its digital estate. |
| **hmpps-auth** | The HMPPS OAuth2 sign-in service. It issues the JWTs this API accepts and owns `auth-db`. |
| **auth-db** | The hmpps-auth Postgres database. This API reads and writes it directly (see [Data model](data-model.md)). |
| **External user / auth user** | A user account held in hmpps-auth itself (`users.source = 'auth'`), as opposed to accounts federated from other systems. These are the only users this API manages. |
| **Auth source** (`AuthSource`) | Where an account comes from: `auth` (External), `azuread` (Microsoft Azure), `delius` (nDelius), `nomis` (DPS), `none`. |
| **DPS** | Digital Prison Services, the NOMIS-backed estate. Appears in admin types `DPS_ADM` / `DPS_LSA`. |
| **Group** | An organisational unit (e.g. `HDC_NPS_NE`, "HDC NPS North East") that external users belong to. Groups decide who may manage whom. |
| **Child group** | A sub-group of a parent group (`child_group`). `GET /users/{id}/groups` expands parents into children by default. A group that has children cannot be deleted. |
| **Group manager** | A caller with `ROLE_AUTH_GROUP_MANAGER`. Can manage only users who share a group with them, and only within their own groups. |
| **Super-user / maintainer** | A caller with `ROLE_MAINTAIN_OAUTH_USERS`, who skips the group checks. |
| **Assignable role** | A role a group offers (`group_assignable_role`). A group manager can grant a user any role assignable through the user's groups. |
| **Automatic role** | An assignable role with `automatic = true`, granted when a user is added to the group. |
| **Admin type** (`AdminType`) | Which admin population may manage a role: `EXT_ADM` (External Administrator), `DPS_ADM` (DPS Central Administrator), `DPS_LSA` (DPS Local System Administrator; always adds `DPS_ADM` as well), `IMS_HIDDEN` (IMS Administrator). Stored comma-separated in `roles.admin_type`. |
| **Hidden role** | A role with `hidden_date` set via `PUT /roles/{code}/hide`. It is excluded from role search lists. |
| **IMS** | A system that manages its own role set through `ROLE_MAINTAIN_IMS_USERS` and `IMS_HIDDEN` roles. The acronym is not expanded in the repository. |
| **CRS group** | A group whose code starts `INT_CR_` or `INT_SP_`. Presumably Commissioned Rehabilitative Services (interventions); the repository does not spell the acronym out. Visible to `ROLE_CONTRACT_MANAGER_VIEW_GROUP`. |
| **Email domain allow list** | The `email_domain` table: domains, stored as LIKE patterns, that external users' emails may belong to. Managed via `/email-domains`, checked via `/validate/email-domain`. |
| **Excluded domains** | `application.email.domain.exclude`: public webmail domains that can never be added to the allow list. |
| **Audit event** | A message published to the HMPPS audit SQS queue via `HmppsAuditService`. This service publishes only `ADD_ROLE`. |

## Telemetry events

These are custom Application Insights events emitted through `TelemetryClient.trackEvent`. Most carry `username` or `admin` (the acting user).

| Event | Emitted by |
|---|---|
| `ExternalUserCreated` | `CreateUserService` |
| `ExternalUserEnabled`, `ExternalUserDisabled` | `UserService` |
| `ExternalUserRoleAddSuccess`, `ExternalUserRoleRemoveSuccess` | `UserRoleService` |
| `ExternalUserGroupAddSuccess`, `UserGroupRemoveSuccess`, `ExternalUserGroupRemoveSuccess` | `UserGroupService` (the last when removed during group deletion) |
| `GroupCreateSuccess`, `GroupUpdateSuccess`, `GroupDeleteSuccess`, `GroupAssignRoleSuccess` | `GroupsService` |
| `GroupChildCreateSuccess`, `GroupChildUpdateSuccess`, `GroupChildDeleteSuccess` | `ChildGroupsService` |
| `RoleCreateSuccess`, `RoleNameUpdateSuccess`, `RoleDescriptionUpdateSuccess`, `RoleAdminTypeUpdateSuccess`, `RoleHiddenSuccess` | `RoleService` |
| `EmailDomainCreateSuccess`, `EmailDomainDeleteSuccess` | `EmailDomainController` |
