# Knowledge base catalog

Each knowledge base is a folder `<id>/` with an `index.md` (what it is, and every page with a one-line summary) and a `kb.json` (provenance; for a repository also the interfaces it provides and consumes).

The catalog is a hierarchy. A system knowledge base describes how several repositories work together; it follows one architecture template (C4 model, arc42 or 4+1 views), which decides its page names, and `index.md` and `integration.md` exist in all of them. The repositories of a system are listed under it by id only: the system's `index.md` says what each one is, and `<id>/index.md` is the repository's own entry page. Start from a system for a question that spans repositories, and from a repository for a question about one codebase.

## Systems

- [HMPPS user management](hmpps-user-management/index.md) — `hmpps-user-management/` — The services, user interface and shared libraries through which HMPPS staff and external users, their roles and groups are managed, with token verification and audit. (C4 model)
  - Repositories: `hmpps-manage-users/`, `hmpps-manage-users-api/`, `hmpps-external-users-api/`, `nomis-user-roles-api/`, `hmpps-audit-api/`, `token-verification-api/`, `hmpps-kotlin-lib/`, `hmpps-spring-boot-sqs/`, `hmpps-typescript-lib/`

