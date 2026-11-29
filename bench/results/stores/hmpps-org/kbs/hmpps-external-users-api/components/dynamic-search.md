---
title: Dynamic user and role search
summary: How GET /users/search and GET /roles[/paged] build SQL strings with UserFilter and RoleFilter, run them through DatabaseClient, and the escaping and sorting caveats of that approach.
order: 35
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/repository/UserFilter.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/repository/UserSearchRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/repository/RoleFilter.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/repository/RoleSearchRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/UserSearchService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/RoleService.kt
---

# Dynamic user and role search

Spring Data R2DBC has no Criteria or Specification API, so the two searches with optional filters build their SQL by hand. `UserFilter` and `RoleFilter` are plain classes whose constructors put together two strings, `sql` and `countSQL`. `UserSearchRepository` and `RoleSearchRepository` run them through `DatabaseClient` and map the rows manually.

## User search (`GET /users/search`, `GET /users/crsgroup/{code}`)

`repository/UserFilter.kt` builds the query from these pieces:

1. `SELECT DISTINCT u.user_id, u.email, ... FROM users u`
2. `INNER JOIN user_role` / `roles`, if role codes were supplied
3. `INNER JOIN user_group` / `groups`, if group codes were supplied
4. `WHERE u.source = 'auth'` (always)
5. `AND r.role_code in ('A','B')`, `AND g.group_code in (...)`
6. A name filter: each whitespace-separated word becomes `%word%`, matched against `email`, `username` (upper-cased), and `first last` / `last first` (lower-cased)
7. `AND u.enabled = true|false` unless the status is `ALL`
8. `countSQL` wraps everything above as `SELECT COUNT(*) AS userCount FROM (...)`
9. `ORDER BY u.last_name, u.first_name LIMIT size OFFSET offset`

`UserSearchService.findUsers` runs the page query and the count query concurrently (`async`) and returns a `PageImpl`. The sort order is fixed in SQL. `defaultSortOrder()` attaches a matching `Sort` (`last_name`, `first_name`) to the page only so that the response reports itself as sorted. Clients cannot change the order.

`findCRSGroupUsers` reuses the same filter with a single group code and a page size of 20000. It returns an empty flow unless the code has a CRS prefix (`service/CRSGroupCheck.kt`).

## Role search (`GET /roles`, `GET /roles/paged`)

`repository/RoleFilter.kt` always starts with `WHERE r.hidden_date IS NULL`. It then adds:

- `LOWER(r.role_name) like '%..%'` for `roleName`
- `r.role_code like '%..%'` (upper-cased) for `roleCode`
- `r.admin_type like '%EXT_ADM%'` for each requested admin type, joined with `AND`, so a role must carry **all** requested types
- Sorting on the first `Pageable` sort property, mapped through `roleName` → `r.role_name` and `roleCode` → `r.role_code`. Any other property falls back to `r.role_name`. Without a `Pageable`, results are ordered by `role_name ASC`.

`RoleController.getRoles` for `/roles/paged` defaults to `@PageableDefault(sort = ["roleName"], direction = ASC)`.

## Caveats

- **Values are interpolated into SQL, not bound.** `UserSearchService.formatName` doubles single quotes in `name` (including the typographic `’`). Role codes and group codes in `UserFilter`, and `roleName`/`roleCode` in `RoleFilter`, are formatted into the string with `String.format` and are **not** escaped in the code shown. Group codes from group managers are filtered against their assignable groups first, but super-user group codes, all role codes, and the role search terms pass through unchanged. Anyone changing these classes should switch to bound parameters or keep the existing escaping in mind.
- The sort column is resolved through a whitelist map, so sort input cannot inject SQL.
- `RoleSearchRepository` does not map `hidden_date`, so `Authority.hiddenDate` is always `null` in search results.
