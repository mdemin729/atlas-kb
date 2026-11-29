---
title: Glossary
summary: System-level terms used across HMPPS user management - auth source, DPS/NOMIS/Delius, external user, LSA, caseload, NWEB, admin types, groups, CRS, allow list, jti/authJwtId, audit streams - with links to the source glossaries.
order: 70
sources:
  - hmpps-manage-users-api/glossary.md
  - hmpps-manage-users/glossary.md
  - hmpps-external-users-api/glossary.md
  - nomis-user-roles-api/glossary.md
  - token-verification-api/glossary.md
  - hmpps-audit-api/glossary.md
---

# Glossary

Each definition below covers a term as it is used across parts. For terms that only one part uses, see that part's glossary:

- [hmpps-manage-users](../hmpps-manage-users/glossary.md)
- [hmpps-manage-users-api](../hmpps-manage-users-api/glossary.md)
- [hmpps-external-users-api](../hmpps-external-users-api/glossary.md)
- [nomis-user-roles-api](../nomis-user-roles-api/glossary.md)
- [token-verification-api](../token-verification-api/glossary.md)
- [hmpps-audit-api](../hmpps-audit-api/glossary.md)

| Term | Meaning across the system | Where it matters |
|---|---|---|
| HMPPS | His Majesty's Prison and Probation Service | Everywhere |
| HMPPS Auth (`hmpps-auth`) | The OAuth2 sign-in service outside this system. It issues all JWTs, serves the JWKS, owns `auth-db` and holds the allowlist and Azure users | All parts ([System context](system-context.md)) |
| Auth source | Where a user's identity lives: `auth` (external user), `nomis` (DPS/prison), `delius` (probation), `azuread`, `none` | `hmpps-manage-users-api` lookups, `hmpps-external-users-api` filters, the UI's `authSource` |
| External user | An `auth`-source account with no NOMIS or nDelius account, managed by `hmpps-external-users-api` in `auth-db` | UI, manage-users-api, external-users-api |
| DPS / NOMIS user | Digital Prison Services user. "DPS user" means a NOMIS account managed through `nomis-user-roles-api` | UI, manage-users-api, nomis-user-roles-api |
| Caseload | A NOMIS establishment (or group) a user can work in. There is also an active/default caseload | UI, manage-users-api, nomis-user-roles-api |
| `NWEB` | The NOMIS pseudo-caseload that DPS roles are held against | manage-users-api bulk jobs and role endpoints, nomis-user-roles-api |
| `DPS_ADM` / `DPS_LSA` / `DPS_GEN` | NOMIS account types to create (central admin, local system admin, general). `DPS_ADM` and `DPS_LSA` are also role admin types | UI, manage-users-api, nomis-user-roles-api |
| Admin type | Who may administer a role: `DPS_ADM`, `DPS_LSA`, `EXT_ADM`, `IMS_HIDDEN`. A role with a DPS admin type is written to NOMIS as well as to the `auth-db` catalogue | manage-users-api, external-users-api ([Data ownership](data.md#roles-live-in-two-places)) |
| LSA | Local System Administrator. Can manage only the NOMIS users it administers (local admin authorities, `administered-by`) | UI, manage-users-api, nomis-user-roles-api |
| Linked account | An extra admin, LSA or general NOMIS account for an existing staff member | UI, manage-users-api (`/linkedprisonusers/*`), nomis-user-roles-api (`/users/link-*-account`) |
| Group / child group | External-user organisational groups. They limit group managers (`ROLE_AUTH_GROUP_MANAGER`) to their own users and can auto-assign roles | UI, manage-users-api, external-users-api |
| CRS group | Group with code prefix `INT_CR_` or `INT_SP_`. Member lists are visible to `ROLE_CONTRACT_MANAGER_VIEW_GROUP`. The sources do not expand "CRS" | UI, manage-users-api, external-users-api |
| Email domain | An entry on the list of domains allowed for external and DPS user emails (`email_domain`), checked through `GET /validate/email-domain` | UI, manage-users-api, external-users-api |
| Allow list | HMPPS Auth's environment access allowlist, managed through `/users/allowlist` | UI, manage-users-api |
| Bulk job | A CSV-driven job that adds roles to many NOMIS users asynchronously | UI, manage-users-api |
| User / service / system token | The caller's forwarded JWT, a client-credentials token used within a request, and a client-credentials token used outside any request | manage-users-api ([Cross-cutting](cross-cutting.md#token-propagation-along-a-request)) |
| `jti` / `authJwtId` | A token's unique id, and the id of the HMPPS Auth session it belongs to. `token-verification-api` indexes tokens by both so it can revoke a whole session | token-verification-api, UI |
| Audit event | `{what, who, when, service, subjectId, subjectType, correlationId, details}` JSON sent to an SQS audit queue | UI, manage-users-api, external-users-api, audit-api |
| Audit stream | `STAFF`, `PRISONER` or `PERSON_ON_PROBATION`. Each has its own queue, schema and REST prefix in `hmpps-audit-api` | audit-api |
| `NURA-*` events | Application Insights custom events that serve as `nomis-user-roles-api`'s audit trail | nomis-user-roles-api |
| `DPS017` | The Helm product id shared by five of the six services (`hmpps-audit-api` uses `DPS018`) | [Containers](containers.md#groups) |
