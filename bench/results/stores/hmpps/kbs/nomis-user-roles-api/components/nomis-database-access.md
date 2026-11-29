---
title: NOMIS database access
summary: How the service talks to NOMIS Oracle: JPA mapping conventions, oms_utils procedure calls, DBA_USERS/SYS.USER$ access, Oracle SHA-1 password check, and the H2 emulation used in dev and tests.
order: 80
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/repository/UserPersonDetailRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/db/H2OmsUtils.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/config/OracleSha1PasswordEncoder.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/UpperCaseNamingStrategy.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/UserPassword.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/AccountDetail.kt
  - src/main/resources/db/migration/V2_1__h2_create_user.sql
  - src/main/resources/application.yml
  - src/main/resources/application-dev.yml
  - src/main/resources/application-oracle.yml
---

# NOMIS database access

The service treats the NOMIS Oracle database as both a relational store and an identity store. This page explains the conventions that make that work and how the code runs without Oracle.

## Connection and JPA settings

| Setting | Value | Where |
|---|---|---|
| Datasource | `${JDBC_URL}`, `${DB_USERNAME}`, `${DB_PASSWORD}` (profile `oracle`) | `application-oracle.yml` |
| Pool | Hikari `Nomis-User-CP`, max 20, connect timeout 2 s, validation 500 ms | `application.yml` |
| Dialect | `org.hibernate.community.dialect.OracleLegacyDialect` | `application.yml` |
| Schema management | `ddl-auto: none`, `generate-ddl: false`, Flyway disabled | `application.yml` |
| Naming | `UpperCaseNamingStrategy` upper-cases column names | `jpa/UpperCaseNamingStrategy.kt` |
| `open-in-view` | `false`. Lazy relations must be loaded inside service transactions | `application.yml` |

Mapping conventions used across `jpa/`:

- Y/N flag columns use Hibernate's `YesNoConverter` (`ACTIVE_FLAG`, `SYSTEM_DATA_FLAG`).
- Filtered collections use `@SQLRestriction`. Examples: `dpsRoles` only where `CASELOAD_ID='NWEB'`, active-only group memberships, staff emails where `OWNER_CLASS='STF' AND INTERNET_ADDRESS_CLASS='EMAIL'`.
- Oracle sequences: `STAFF_ID`, `ROLE_ID` and `INTERNET_ADDRESS_ID` with `allocationSize = 1`.
- `@BatchSize` (100–1000) on collections and `Caseload` to avoid N+1 queries.

## Oracle account operations (`oms_utils`)

NOMIS users are Oracle schema users, so account lifecycle is handled by the NOMIS PL/SQL package `oms_utils`. It is called through native `@Modifying` queries in `jpa/repository/UserPersonDetailRepository.kt`:

| Repository method | SQL |
|---|---|
| `createUser(username, password, profile)` | `call oms_utils.create_user(:username, :password, :profile)` |
| `expirePassword(username)` | `call oms_utils.expire_password(:username)` |
| `dropUser(username)` | `call oms_utils.drop_user(:username)` |
| `changePassword(username, password)` | `call oms_utils.change_user_password(:username, :password)` |
| `lockUser` / `unlockUser` | `call oms_utils.lock_user(...)` / `unlock_user(...)` |
| `recordLogonDate` | `call oms_utils.record_logon_date(:username)` |

The package itself lives in NOMIS and is not in this repository, so its behaviour (password rules, auditing, transaction semantics) cannot be determined here. The service only depends on two of its error codes, which `changePasswordWithValidation` translates: `20001` (password rejected) and `20087` (password reused).

## Reading account state

- `UserPersonDetail` maps `DBA_USERS` as a `@SecondaryTable` joined on `USERNAME`. The embedded `AccountDetail` reads `ACCOUNT_STATUS`, `PROFILE` and `expiry_date`. Status strings map to `AccountStatus` (`OPEN`, `EXPIRED`, `EXPIRED(GRACE)`, `LOCKED(TIMED)`, `LOCKED`, and their combinations), which drive `active`, `locked` and `expired` in responses.
- `PROFILE` is `TAG_GENERAL` or `TAG_ADMIN` (`jpa/AccountProfile.kt`).
- `UserPassword` maps `SYS."USER$"` (`NAME`, `SPARE4`) read-only, for password verification. The database user therefore needs read access to `SYS.USER$` and `DBA_USERS`. The grants themselves are not in this repository.

## Password verification

`config/OracleSha1PasswordEncoder.kt` implements Spring's `PasswordEncoder` for Oracle 11g-style hashes:

```
S:<SHA1(password bytes + salt bytes) as 40 upper-case hex><salt as 20 upper-case hex>
```

`matches` takes the salt from characters 42–62, recomputes the hash, and compares the two with a constant-time `PasswordEncoderUtils.equals`. `UserService.authenticateUser` uses it for `POST /users/{username}/authenticate`. A missing user gives a `null` hash, which never matches.

## H2 emulation (dev profile and tests)

With the `dev` profile (`application-dev.yml`) the app uses `jdbc:h2:mem:nomis-db;MODE=Oracle`, and Flyway runs `classpath:db/migration` plus `classpath:db/dev`:

- `V1_1` … `V1_18`: H2 versions of the NOMIS tables plus seed data (caseloads, roles, local admin authorities). `V1_8__DBA_USERS.sql` and `V1_21__SYS_USER.sql` fake the Oracle dictionary tables. `V1_9` creates `PERSONNEL_IDENTIFICATIONS`, which no entity maps.
- `V2_1__h2_create_user.sql` creates schema `oms_utils` and registers H2 `ALIAS`es pointing at the static methods of `db/H2OmsUtils.kt`, so the same `call oms_utils.*` SQL works on H2.
- `V4_0__reference_codes_and_staff_location_role.sql` adds `REFERENCE_CODES` and `STAFF_LOCATION_ROLES`.
- `db/dev/V3_1__user_data.sql` seeds development users.

`H2OmsUtils` imitates the Oracle semantics with `CREATE USER` / `DROP USER` / `ALTER USER` plus updates to `DBA_USERS.ACCOUNT_STATUS` (`OPEN`, `EXPIRED`, `LOCKED`). One quirk: `changePassword` binds `username` rather than `password` as the new password, then reopens an `EXPIRED` account. Only the H2 path does this; production uses the real `oms_utils`.

Because the H2 migrations live under `db/migration`, the AGENTS.md rule "add Flyway migrations for any schema change; never edit a released migration" applies to **this emulated schema**. The real NOMIS schema is managed outside this repository.
