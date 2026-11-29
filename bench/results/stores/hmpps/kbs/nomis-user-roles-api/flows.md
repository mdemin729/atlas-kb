---
title: Runtime flows
summary: Sequence diagrams for the key scenarios: request authorisation, creating a general user (staff row, caseloads, Oracle schema user), sign-in support (authenticate, record logon), and DPS role assignment.
order: 100
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/service/UserService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/resource/UserAccountResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/resource/UserManagementResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/UserPersonDetail.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/UserCaseload.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/repository/UserPersonDetailRepository.kt
---

# Runtime flows

## 1. Every request: token validation and authorisation

```mermaid
sequenceDiagram
  participant client as Caller
  participant sec as Spring Security resource server
  participant ctl as Controller
  participant auth as HMPPS Auth
  client->>sec: HTTPS request with Bearer JWT
  sec->>auth: GET api.base.url.oauth/.well-known/jwks.json (cached)
  sec->>sec: verify signature, map authorities
  sec->>ctl: invoke method
  ctl->>ctl: PreAuthorize hasRole check
  alt role missing
    ctl-->>client: 403 ErrorResponse
  else allowed
    ctl-->>client: 2xx JSON
  end
```

The resource-server configuration comes from `hmpps-kotlin-spring-boot-starter`, and `HmppsAuthenticationHolder` provides the caller's username and authorities. The username is used for `/me*`, for LSA scoping in searches, and as the `admin` property in telemetry.

## 2. Create a general user account

`POST /users/general-account` with `ROLE_CREATE_USER`.

```mermaid
sequenceDiagram
  participant client as Admin UI
  participant res as UserAccountResource
  participant svc as UserService
  participant repo as UserPersonDetailRepository
  participant db as NOMIS Oracle
  participant ai as App Insights
  client->>res: POST /users/general-account
  res->>svc: createGeneralUser(request)
  svc->>repo: findById(USERNAME)
  alt exists
    svc-->>client: 409 Conflict
  end
  svc->>svc: new Staff (upper-case names, ACTIVE, email)
  svc->>svc: new UserPersonDetail type GENERAL
  svc->>db: load caseloads NWEB and defaultCaseloadId
  svc->>svc: addCaseload x2, join linked user groups, set working caseload
  svc->>repo: saveAndFlush
  repo->>db: INSERT STAFF_MEMBERS, INTERNET_ADDRESSES, STAFF_USER_ACCOUNTS, USER_ACCESSIBLE_CASELOADS, LAA_GENERAL_USERS
  svc->>repo: createUser(username, random password, TAG_GENERAL)
  repo->>db: call oms_utils.create_user
  svc->>repo: expirePassword(username)
  repo->>db: call oms_utils.expire_password
  svc->>ai: trackEvent NURA-general-user-created
  svc-->>client: 201 UserSummary
```

The new user cannot sign in with the generated password, because it is already expired. How the user gets their first password (for example through a reset in HMPPS Auth) is decided outside this repository. The admin and local-admin variants differ only in the caseloads (`CADM_I`) and in the administrator group rows; see [User accounts](components/user-accounts.md#account-creation-and-linking).

## 3. Sign-in support: authenticate and record logon

```mermaid
sequenceDiagram
  participant signin as Sign-in service
  participant res as UserManagementResource
  participant svc as UserService
  participant enc as OracleSha1PasswordEncoder
  participant db as NOMIS Oracle
  signin->>res: POST /users/USERNAME/authenticate with password
  res->>svc: authenticateUser
  svc->>db: SELECT SPARE4 FROM SYS.USER$ WHERE NAME = USERNAME
  svc->>enc: matches(password, hash)
  alt no match
    res-->>signin: 401
  else match
    res-->>signin: 200
    signin->>res: POST /users/USERNAME/record-sign-in
    res->>svc: recordLogonDate
    opt feature.record-logon-date is true
      svc->>db: call oms_utils.record_logon_date
    end
  end
```

The caller is not named in the repository. All these endpoints require `ROLE_MANAGE_NOMIS_USER_ACCOUNT`, and the same role also guards `lock-user`, `unlock-user` and `change-password`. That combination fits an authentication service (HMPPS Auth) handling NOMIS logins. `/authenticate` does not check account status. A caller has to read `GET /users/{username}` (`locked`, `expired`, `active`) separately.

## 4. Assign a DPS role to a user

`POST /users/{username}/roles/{roleCode}` (default `caseloadId=NWEB`).

```mermaid
sequenceDiagram
  participant client as Admin UI
  participant svc as UserService
  participant user as UserPersonDetail
  participant uc as UserCaseload
  participant db as NOMIS Oracle
  client->>svc: addRoleToUser(username, roleCode, NWEB)
  svc->>db: load user with caseloads
  opt user lacks NWEB
    svc->>user: addCaseload(NWEB)
  end
  alt roleCode is OAUTH_ADMIN and caller lacks ROLE_OAUTH_ADMIN
    svc-->>client: 403
  end
  svc->>db: findByCode(roleCode)
  svc->>user: addRole(role, NWEB)
  user->>uc: addRole
  alt already assigned
    uc-->>client: 409
  else role type differs from caseload type
    uc-->>client: 400
  end
  svc->>svc: trackEvent NURA-add-role-to-user
  svc-->>client: 201 UserRoleDetail
  Note over svc,db: commit flushes INSERT USER_CASELOAD_ROLES
```

Bulk and reassignment variants are described in [Roles](components/roles.md).
