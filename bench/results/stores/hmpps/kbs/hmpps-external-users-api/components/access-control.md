---
title: Access control
summary: How a request is authorised - JWT validation against hmpps-auth, authority extraction, @PreAuthorize role checks, and the MaintainUserCheck group-overlap rules for group managers and IMS maintainers.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/config/ResourceServerConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/config/AuthAwareTokenConverter.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/config/AuthenticationFacade.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/config/SecurityUserContext.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/security/MaintainUserCheck.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/UserGroupService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/UserSearchService.kt
---

# Access control

Authorisation happens in three stages: token validation, a role check on each endpoint, and data-level checks in the services. The third stage is the one most easily missed when changing code.

## 1. Token validation

`config/ResourceServerConfiguration.kt` sets up a WebFlux security chain with CSRF disabled. It permits `/webjars/**`, `/favicon.ico`, `/csrf`, `/health/**`, `/info`, `/v3/api-docs/**`, `/swagger-ui/**` and `/swagger-ui.html`, and requires authentication for every other path. Tokens are validated as OAuth2 resource-server JWTs against `${api.base.url.oauth}/.well-known/jwks.json`, which is hmpps-auth's JWKS.

`config/AuthAwareTokenConverter.kt` turns the JWT into an `AuthAwareAuthenticationToken`:

| JWT claim | Use |
|---|---|
| `user_name` | Principal, when present (user tokens) |
| `client_id` | Principal when `user_name` is absent (client-credentials tokens) |
| `authorities` | Added as `SimpleGrantedAuthority` values (e.g. `ROLE_MAINTAIN_OAUTH_USERS`), alongside the standard `scope`-derived authorities |

`config/AuthenticationFacade.kt` reads the reactive security context. Services use it for `getUsername()` (the admin name recorded in telemetry and audit), `hasRoles(...)` (matches whether or not the `ROLE_` prefix is present) and `isMaintainImsUser()`. `config/ClientTrackingWebFilter.kt` separately parses the bearer token to tag the current OpenTelemetry span with `username` and `clientId`.

## 2. Endpoint role checks

`@EnableReactiveMethodSecurity` turns on `@PreAuthorize` on controller methods. The role required by each endpoint is listed in [Interfaces](../interfaces.md). The main roles are:

| Role | Grants |
|---|---|
| `ROLE_MAINTAIN_OAUTH_USERS` | Super-user for external users: any user, any group, all `EXT_ADM` roles. The only role that can create, rename or delete groups and child groups |
| `ROLE_AUTH_GROUP_MANAGER` | Group manager: user operations restricted to users in the manager's own groups |
| `ROLE_MAINTAIN_IMS_USERS` | System role for IMS. Can read, add and remove `IMS_HIDDEN` roles on any user without the group check |
| `ROLE_OAUTH_ADMIN` | Also allows the `OAUTH_ADMIN` role to be assigned |
| `ROLE_ROLES_ADMIN` | Create and amend roles |
| `ROLE_MAINTAIN_EMAIL_DOMAINS` | Manage the email-domain allow list |
| `ROLE_CONTRACT_MANAGER_VIEW_GROUP` | View CRS groups and their members |
| `ROLE_VIEW_USER_GROUPS` | Read any user's groups without the group check |
| `ROLE_VIEW_USER_DETAIL` | `GET /users/lastnames` |

Some endpoints have **no** `@PreAuthorize` and accept any authenticated token: `GET /users?email=`, `GET /users/{username}`, `GET /users/me/assignable-groups`, `GET /users/{userId}/assignable-roles`, `GET /users/me/searchable-roles` and `GET /validate/email-domain`. For the assignable and searchable role and group endpoints, the result set still depends on the caller's roles and groups. `GET /users/{username}` and `GET /users?email=` apply no further filtering.

## 3. Data-level checks (`security/MaintainUserCheck.kt`)

```mermaid
flowchart TD
  start["Service needs to act on target user U"]
  ims{"Caller has<br/>ROLE_MAINTAIN_IMS_USERS?<br/>(user-role operations only)"}
  super{"Caller has<br/>ROLE_MAINTAIN_OAUTH_USERS?"}
  overlap{"groups(caller) and groups(U)<br/>intersect?"}
  ok["Allowed"]
  deny["UserGroupRelationshipException<br/>HTTP 403"]

  start --> ims
  ims -->|"yes"| ok
  ims -->|"no"| super
  super -->|"yes"| ok
  super -->|"no"| overlap
  overlap -->|"yes"| ok
  overlap -->|"no"| deny
```

- `ensureUserLoggedInUserRelationship(userName)` fetches the caller's groups and the target user's groups in parallel (`async`) and throws `UserGroupRelationshipException` if they have no group in common. Callers include `UserService` (password check, email update, enable, disable), `UserSearchService.getUserByUserId`, `UserRoleService` (get, add and remove roles, skipped for IMS maintainers) and `UserGroupService` (get groups, skipped for `ROLE_VIEW_USER_GROUPS`; add group).
- `ensureMaintainerGroupRelationship(maintainerName, groupCode)` requires a group manager to be a member of the group. It is used by `GroupsService.getGroupDetail`, and failure throws `GroupRelationshipException` (403).
- `UserGroupService.checkGroupModifier` makes a group manager unable to add a user to, or remove a user from, a group the manager does not belong to (`UserGroupManagerException`, 400). `UserLastGroupException` (403) stops a group manager from removing a user's last group, which would leave the user unmanageable.
- `CreateUserService.getInitialGroups` lets a group manager create users only in their own groups, and requires at least one group code. A super-user may create a user with no groups.
- `UserSearchService.limitGroupSearchCodesByUserAuthority` limits group-manager searches to the manager's groups. A caller with neither role gets an empty group list, which produces an unrestricted search. In practice the endpoint's `@PreAuthorize` already demands one of the two roles.

## Error mapping

All of these exceptions are translated in `config/HmppsExternalUsersApiExceptionHandler.kt`. `AccessDeniedException` (failed `@PreAuthorize`), `UserGroupRelationshipException`, `GroupRelationshipException` and `UserLastGroupException` become 403. `UserGroupManagerException` and `UserRoleException` become 400. `UserRoleExistsException` becomes 409. Spring Security's `UsernameNotFoundException` becomes 404.
