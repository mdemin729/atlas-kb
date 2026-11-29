---
title: Runtime flows
summary: Sequence diagrams for creating an external user, adding a user to a group (with automatic role assignment and ADD_ROLE audit), adding roles, enable/disable, deleting a group, and email-domain validation.
order: 50
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/CreateUserService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/UserGroupService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/UserRoleService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/UserService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/GroupsService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/EmailDomainService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/VerifyEmailDomainService.kt
---

# Runtime flows

Every request starts by validating the JWT and running the `@PreAuthorize` check (see [Access control](components/access-control.md)). The diagrams below begin after that point.

## Create an external user

`POST /users/user/create` goes to `CreateUserService.createUserByEmail` (`service/CreateUserService.kt:36`) and runs in a single transaction.

```mermaid
sequenceDiagram
  participant c as Client
  participant ctl as UserController
  participant svc as CreateUserService
  participant ugs as UserGroupService
  participant db as auth-db
  participant ai as App Insights
  c->>ctl: POST /users/user/create {email, firstName, lastName, groupCodes}
  ctl->>svc: createUserByEmail
  svc->>db: find user by UPPER(email) as username, source auth
  alt username exists
    svc-->>c: 409 UserExistsException
  end
  svc->>db: find users by email, source auth
  alt email exists
    svc-->>c: 409 UserExistsException
  end
  svc->>ugs: getAssignableGroups(caller)
  Note over svc: no groupCodes is allowed only for MAINTAIN_OAUTH_USERS<br/>otherwise 400 groupCode missing or notfound
  svc->>db: INSERT users (username=UPPER(email), enabled=true, source=auth)
  svc->>db: INSERT user_group rows
  svc->>db: SELECT roles assignable to those groups
  svc->>db: INSERT user_role rows
  svc->>ai: ExternalUserCreated
  svc-->>c: 200 new user UUID
```

The user is created with `enabled=true`, no password and `verified=false`. Note that `saveUserRoles` uses `findRolesByGroupCode`, which returns **all** of each group's assignable roles, not only those flagged `automatic`. This differs from the add-to-group flow below. The code does not show how the new user is told to set a password. That presumably happens in hmpps-auth, which this repository does not determine.

## Add a user to a group

`PUT /users/{userId}/groups/{group}` goes to `UserGroupService.addGroupByUserId` (`service/UserGroupService.kt:82`).

```mermaid
sequenceDiagram
  participant c as Client
  participant ugs as UserGroupService
  participant muc as MaintainUserCheck
  participant urs as UserRoleService
  participant db as auth-db
  participant sqs as Audit SQS
  c->>ugs: addGroupByUserId(userId, groupCode)
  ugs->>db: find group by code
  ugs->>db: groups of user
  alt already a member
    ugs-->>c: 400 group exists
  end
  ugs->>ugs: checkGroupModifier (manager must own group)
  ugs->>muc: ensureUserLoggedInUserRelationship
  ugs->>db: INSERT user_group
  ugs->>db: automatic roles of group
  ugs->>urs: getUserRoles(userId)
  ugs->>urs: addRolesByUserId(missing automatic roles)
  urs->>db: INSERT user_role per role (validated as assignable)
  urs->>sqs: ADD_ROLE audit event
  ugs-->>c: 204
```

`addRolesByUserId` checks every role again: the role must exist, the user must not already have it, and it must be assignable by the caller. A failure partway through rolls back the whole transaction. Because `addRolesByUserId` always calls `publishAuditEvent`, an `ADD_ROLE` message is published even when the list of roles to add is empty.

## Add roles to a user

`POST /users/{userId}/roles` (body: a list of role codes) goes to `UserRoleService.addRolesByUserId` (`service/UserRoleService.kt:80`).

1. The user is loaded. Unless the caller has `ROLE_MAINTAIN_IMS_USERS`, the group-relationship check runs.
2. Each code is trimmed, upper-cased and stripped of any `ROLE_` prefix.
3. For each code the service finds the role (400 `role.notfound` if missing), rejects it if already held (409 `role.exists`), and checks that it is in the caller's assignable set (`IMS_HIDDEN` roles for IMS maintainers). If not, it returns 400 `invalid`. It then inserts the `user_role` row.
4. After all inserts, it records an `ExternalUserRoleAddSuccess` telemetry event per role and publishes **one** audit message: `what=ADD_ROLE`, `who=<admin>`, `subjectId=<userId>`, `subjectType=USER_ID`, `service=hmpps-external-users-api`, `details={"addedRoles":[...]}`.

Removing a role (`DELETE /users/{userId}/roles/{role}`) runs the same checks and emits `ExternalUserRoleRemoveSuccess`. It publishes no audit message.

## Enable and disable a user

```mermaid
sequenceDiagram
  participant c as Client
  participant us as UserService
  participant muc as MaintainUserCheck
  participant db as auth-db
  c->>us: PUT /users/{userId}/enable
  us->>db: findById
  us->>muc: ensureUserLoggedInUserRelationship
  Note over us: enabled=true, inactiveReason=null
  alt lastLoggedIn older than login-days (90)
    Note over us: lastLoggedIn = now minus 83 days
  end
  us->>db: UPDATE users
  us-->>c: 200 and ExternalUserEnabled event
```

The `lastLoggedIn` reset gives a re-enabled user a 7-day grace period (`loginDaysTrigger - 7`). This assumes that some other process (presumably in hmpps-auth, not in this repository) disables accounts that have been inactive for `login-days`. Disabling (`PUT /users/{userId}/disable`) sets `enabled=false`, stores the reason, and emits `ExternalUserDisabled`.

## Delete a group

`DELETE /groups/{group}` goes to `GroupsService.deleteGroup` (`service/GroupsService.kt:112`). If the group has child groups, it returns 409. Otherwise every `auth` user in the group is removed through `UserGroupService.removeUserGroup`, which emits `ExternalUserGroupRemoveSuccess` per user. The group row is then deleted and `GroupDeleteSuccess` is emitted. The deletion runs as a single transaction. The code does not delete `group_assignable_role` rows for the group first, so whether the delete succeeds depends on the FK constraint in `auth-db` (`group_assignable_role_group_fk`, no cascade in the local migration).

## Email-domain validation

`GET /validate/email-domain?emailDomain=x` goes to `VerifyEmailDomainService.isValidEmailDomain`, which runs `SELECT COUNT(*) FROM email_domain WHERE :domainName like name` with the lower-cased domain. Stored names begin with `%` (`EmailDomainService.addDomain` prepends one), so `%justice.gov.uk` matches `digital.justice.gov.uk` as well as `justice.gov.uk`. When a domain is added, it is rejected (409) if it already exists or appears in `application.email.domain.exclude` (`config/EmailDomainExclusions.kt`), a fixed list of public webmail providers such as `gmail.com` and `hotmail.co.uk`.
