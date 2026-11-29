---
title: Data model
summary: Tables of the shared auth-db schema used by this API (users, roles, groups, child_group, join tables, email_domain), their entity classes, and how the Flyway migrations are used locally only.
order: 40
sources:
  - src/main/resources/db/migration/auth/V1_0__create_tables.sql
  - src/main/resources/db/migration/auth/V1_2__primary_key.sql
  - src/main/resources/db/migration/auth/V1_3__add_hide_role_column.sql
  - src/main/resources/db/migration/auth_postgresql/V1_1__auto_create_id.sql
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/repository/entity/User.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/repository/entity/Authority.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/repository/entity/ChildGroup.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/repository/entity/GroupAssignableRole.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/repository/UserGroupRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/repository/RoleRepository.kt
---

# Data model

## Ownership

All data lives in **`auth-db`**, the Postgres database of hmpps-auth (see [Architecture](architecture.md#key-design-decisions)). Production runs with `spring.flyway.enabled: false` (`src/main/resources/application.yml`), so this service never migrates the production schema. The migrations in this repository rebuild the relevant part of the auth schema for local development and tests:

| Location | Contents | Applied when |
|---|---|---|
| `db/migration/auth/V1_0__create_tables.sql` | Base tables | `local-postgres` / `auth-seed` / `test` profiles |
| `db/migration/auth_postgresql/V1_1__auto_create_id.sql` | `pgcrypto` and `gen_random_uuid()` defaults on the id columns (selected through `auth_{vendor}`) | same |
| `db/migration/auth/V1_2__primary_key.sql` | Composite primary keys on the join tables | same |
| `db/migration/auth/V1_3__add_hide_role_column.sql` | `roles.hidden_date` | same |
| `db/migration/dev/data/auth/V900_*` | Seed roles, email domains, groups/roles and users | `auth-seed` (part of the `test` profile group) |

`AGENTS.md` asks for new schema changes to go in `auth_postgresql` unless they must also apply to the legacy auth schema. Because the production schema is owned by hmpps-auth, a change made only here has no effect in deployed environments.

## Entity-relationship diagram

```mermaid
erDiagram
  users ||--o{ user_role : has
  roles ||--o{ user_role : granted
  users ||--o{ user_group : member_of
  groups ||--o{ user_group : contains
  groups ||--o{ child_group : parent_of
  groups ||--o{ group_assignable_role : offers
  roles ||--o{ group_assignable_role : offered_by

  users {
    uuid user_id PK
    varchar username UK
    varchar password
    varchar email
    varchar first_name
    varchar last_name
    boolean verified
    boolean locked
    boolean enabled
    timestamp last_logged_in
    varchar source
    varchar inactive_reason
  }
  roles {
    uuid role_id PK
    varchar role_code UK
    varchar role_name
    text role_description
    varchar admin_type
    timestamp hidden_date
  }
  groups {
    uuid group_id PK
    varchar group_code UK
    varchar group_name
  }
  child_group {
    uuid child_group_id PK
    varchar child_group_code UK
    varchar child_group_name
    uuid group_id FK
  }
  user_role {
    uuid user_id PK
    uuid role_id PK
  }
  user_group {
    uuid user_id PK
    uuid group_id PK
  }
  group_assignable_role {
    uuid group_id PK
    uuid role_id PK
    boolean automatic
  }
  email_domain {
    uuid email_domain_id PK
    varchar name UK
    varchar description
  }
```

The `users` table has more columns that this API does not map: `master`, `password_expiry`, `mfa_preference`, `pre_disable_warning` and `create_datetime`. Those belong to hmpps-auth.

## Entities and repositories

| Table | Entity | Repositories | Notes |
|---|---|---|---|
| `users` | `entity/User.kt` | `UserRepository`, `UserSearchRepository` | Username is always stored upper-case (`setUsername`). `getFirstName()` falls back to the username. `password` is mapped only to answer `hasPassword()`. `setDisabled(false)` sets `enabled=false`: the parameter is the new enabled value, despite the name. |
| `roles` | `entity/Authority.kt` | `RoleRepository`, `RoleSearchRepository` | `admin_type` is a comma-separated list of `AdminType` codes (`EXT_ADM`, `DPS_ADM`, `DPS_LSA`, `IMS_HIDDEN`). Equality is by `roleCode`. `removeRolePrefixIfNecessary` strips `ROLE_`. |
| `groups` | `entity/Group.kt` | `GroupRepository` | Group codes are upper-cased on create. |
| `child_group` | `entity/ChildGroup.kt` | `ChildGroupRepository` | Shares the `GroupIdentity` interface with `Group`, so either can be returned as a "group". |
| `group_assignable_role` | `entity/GroupAssignableRole.kt` | `GroupAssignableRoleRepository` | `automatic=true` means the role is auto-granted when a user joins the group. The entity default is `true`, so `POST /groups/{group}/roles/{role}` always creates automatic roles. |
| `user_role` | `entity/UserRole.kt` | `UserRoleRepository` (DatabaseClient insert/delete), `UserRoleCoroutineRepository` (bulk `saveAll` on create) | |
| `user_group` | `entity/UserGroup.kt` | `UserGroupRepository` (DatabaseClient), `UserGroupCoroutineRepository` | `insertUserGroup` uses a positional `INSERT INTO user_group VALUES(:groupId, :userId)`, so it depends on the column order `group_id, user_id`. |
| `email_domain` | `entity/EmailDomain.kt` | `EmailDomainRepository` | `name` is stored as a SQL LIKE pattern with a leading `%` (e.g. `%justice.gov.uk`). `countMatching` runs `:domainName like name`. |

## Semantics worth knowing

- **Roles a caller can assign.** For `ROLE_MAINTAIN_OAUTH_USERS` this is every role whose `admin_type` contains `EXT_ADM`, with `OAUTH_ADMIN` filtered out unless the caller also has `ROLE_OAUTH_ADMIN`. For anyone else it is the union of `group_assignable_role` rows across the groups of the target user (or of the caller, for searchable roles). See `service/UserRoleService.kt:70`.
- **IMS roles.** Callers with `ROLE_MAINTAIN_IMS_USERS` may only add or remove roles whose `admin_type` contains `IMS_HIDDEN`, and they skip the group-relationship check.
- **Hidden roles.** `hidden_date IS NOT NULL` excludes a role from `RoleFilter` searches (`GET /roles`, `/roles/paged`). It is still returned by direct lookups such as `GET /roles/{role}` and by user-role queries.
- **CRS groups.** Any group whose code starts with `INT_CR_` or `INT_SP_` (`service/CRSGroupCheck.kt`).
- **Child groups instead of parents.** `GET /users/{userId}/groups` with `children=true` (the default) replaces each parent group that has child groups with those children.
