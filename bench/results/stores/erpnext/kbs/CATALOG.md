# Knowledge base catalog

Each knowledge base is a folder `<id>/` with an `index.md` (what it is, and every page with a one-line summary) and a `kb.json` (provenance; for a repository also the interfaces it provides and consumes).

The catalog is a hierarchy. A system knowledge base describes how several repositories work together; it follows one architecture template (C4 model, arc42 or 4+1 views), which decides its page names, and `index.md` and `integration.md` exist in all of them. The repositories of a system are listed under it by id only: the system's `index.md` says what each one is, and `<id>/index.md` is the repository's own entry page. Start from a system for a question that spans repositories, and from a repository for a question about one codebase.

## Repositories that are not part of any system

- [erpnext](erpnext/index.md) — `erpnext/` — ERPNext v16.63.0, an open-source ERP built as a Frappe app covering accounting, stock, selling, buying, manufacturing, assets, projects and CRM, with a React banking reconciliation UI. (repository https://github.com/frappe/erpnext @ 316a03a7b6)

