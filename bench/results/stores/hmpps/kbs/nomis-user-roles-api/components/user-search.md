---
title: User search and download
summary: How GET /users, /users/download and /users/download/admins filter NOMIS users (UserFilter, UserSpecification), LSA scoping, sorting, and the two-step ID paging used for performance.
order: 50
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/resource/UserResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/specification/UserSpecification.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/repository/UserPersonDetailPageRepositoryImpl.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/repository/UserPersonDetailRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/service/UserService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/transformer/Transformers.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/AccountStatus.kt
---

# User search and download

Three endpoints in `resource/UserResource.kt` share one filter model:

| Endpoint | Result | Paging | Service method |
|---|---|---|---|
| `GET /users` | `Page<UserSummaryWithEmail>` | yes (default sort `lastName,firstName` ASC; `spring.data.web.pageable.max-page-size: 20000`) | `UserService.findUsersByFilter` |
| `GET /users/download` | `List<UserSummaryWithEmail>` | no | `UserService.downloadUserByFilter` |
| `GET /users/download/admins` | `List<GroupAdminSummaryWithEmail>` (adds the active groups each user administers) | no | `UserService.downloadAdminByFilter` |

The two download endpoints have no `@PreAuthorize`, so any authenticated token can call them. The LSA scoping described below still applies.

## Filter parameters → `UserFilter`

The controller builds a `data/filter/UserFilter.kt`. Blank strings become `null`.

| Query param | Filter field | Predicate in `UserSpecification` |
|---|---|---|
| (token) | `localAdministratorUsername` | `administeredBy`: user is an active member of a user group whose active administrators include the caller |
| `nameFilter` | `name` | One word: prefix `LIKE` on first name, last name, username, or upper-cased email. Two words (split on space or comma): first/last in either order |
| `status` (`ALL` / `ACTIVE` / `INACTIVE`, default `ALL`) | `status` | `DBA_USERS.ACCOUNT_STATUS IN (…)`, using `AccountStatus.activeStatuses()` / `inActiveStatuses()` |
| `activeCaseload` | `activeCaseloadId` | Working caseload equals the value (ignored when `showOnlyLSAs`) |
| `caseload` | `caseloadId` | User has the caseload. Combined with `nomisRole` it means the user has that role *at* that caseload |
| `nomisRole` | `nomisRoleCode` | Without `caseload`: role held at any caseload (can return duplicates, as the API doc warns) |
| `accessRoles` (list) | `roleCodes` | DPS roles (`NWEB`). With `inclusiveRoles=false` the user must have **all** of them; with `true` **any** (adds `DISTINCT`) |
| `showOnlyLSAs` | `showOnlyLSAs` | With `activeCaseload`: an administrator row for that group, with `active = showOnlyLSAs`. Without it: any active administrator row |
| `userType` (`GENERAL`/`ADMIN`; `GET /users` only) | `userType` | `STAFF_USER_TYPE` equals the value |

"Active" status means not locked, and not expired unless in the grace period (`jpa/AccountStatus.kt:30`).

### Local administrator scoping

`localAdministratorUsernameWhenNotCentralAdministrator()` (`resource/UserResource.kt:589`) returns the caller's username unless the token holds `ROLE_MAINTAIN_ACCESS_ROLES_ADMIN` or `ROLE_NOMIS_MANAGE_USERS__USER_ACCOUNTS__RO`. A caller with only `ROLE_MAINTAIN_ACCESS_ROLES` (an LSA) therefore sees only the users in groups they administer. A client-credentials token with no username would get `null`, and the scope is not applied in that case. This follows from the code: `hmppsAuthenticationHolder.username` is nullable.

## Paging strategy

Paging over a query with collection joins can produce duplicates and in-memory pagination. To avoid that, `findUsersByFilter` takes two steps:

1. `UserPersonDetailPageRepositoryImpl.findPageOfIds` runs a criteria query that selects `DISTINCT username` with the specification predicates, applies the sort (resolving dot paths such as `staff.lastName` with LEFT joins), and applies offset/limit. A second query counts distinct usernames.
2. `findAllByUsernameIn(ids)` loads the entities with the `user-person-detail-graph` entity graph (staff and active caseload). The results are then re-ordered to match the ID page.

Sort keys from the API are mapped to entity paths by `mapUserSummarySortProperties` (`jpa/transformer/Transformers.kt:33`): `firstName→staff.firstName`, `lastName→staff.lastName`, `status→accountDetail.accountStatus`, `activeCaseload→activeCaseLoad.id`. When `inclusiveRoles=true` the sort is replaced with `username`. Note: the lambda `{ "username" }` replaces every requested sort property with `username`.

`dpsRoleCount` in paged results comes from the lazily loaded `dpsRoles` collection (`@BatchSize(1000)`, restricted to `CASELOAD_ID='NWEB'`).

## Download strategy

The download endpoints use `findAll(spec)` with the `user-person-detail-download-graph` entity graph, which also loads staff emails, the active caseload and admin-group rows. They then run **one** grouped JPQL count, `findUserDpsRolesCountByUsernames`, so the DPS role count does not trigger N+1 queries (`UserService.getUserDetailsAndDpsRoleCounts`).

## Output formatting

- Names are title-cased (`WordUtils.capitalizeFully`).
- Caseload names go through `AbbreviationsProcessor.capitalizeLeavingAbbreviations`, which keeps known prison abbreviations such as `HMP`, `YOI` and `VCC` upper-case.
- `email` is `Staff.primaryEmail()`: a `justice.gov.uk` address if there is one, otherwise the first.

## Other lookups in `UserResource`

- `GET /users/staff`: exact, case-insensitive first+last name (derived query `findAllByStaff_FirstNameIgnoreCaseAndStaff_LastNameIgnoreCase`).
- `GET /users/emails`: Oracle-specific native `LISTAGG` query (`jpa/repository/UserAndEmailRepository.kt`). It does not work on the H2 profile unless H2 supports `LISTAGG` in Oracle mode; this was not verified.
- `GET /users/basic/...` and `GET /users/lastnames`: native projections (`UserBasicDetailsRepository`, `UserLastNameRepository`) that avoid loading full entities.
- `GET /users/{username}/administered-by/{lsa}`: JPQL `EXISTS` over `UserGroupMember` × `UserGroupAdministrator`, both active (`UserPersonDetailRepository.kt:102`).
