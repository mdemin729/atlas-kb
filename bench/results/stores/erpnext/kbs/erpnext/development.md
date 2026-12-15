---
title: Development, testing and release
summary: How to install ERPNext in a bench, run tests, lint, build the banking and islands front-ends, and how CI (MariaDB/Postgres tests, patch test, assets) and semantic-release work.
order: 60
sources:
  - README.md
  - pyproject.toml
  - .pre-commit-config.yaml
  - .releaserc
  - .github/workflows/server-tests-mariadb.yml
  - .github/workflows/patch.yml
  - .github/workflows/assets.yml
  - .github/workflows/docker-release.yml
  - banking/package.json
  - islands/package.json
---

# Development, testing and release

## Prerequisites

ERPNext is a Frappe app: it cannot run alone. It needs a bench with the Frappe framework satisfying `[tool.bench.frappe-dependencies] frappe = ">=16.60.0,<17.0.0"` (`pyproject.toml`), Python `>=3.14` (`requires-python`), a database (MariaDB 11.8 in the CI image `ghcr.io/frappe/erpnext-ci-mariadb:py3.14-node24-mariadb11.8`, or PostgreSQL), Redis, and Node 24 for asset builds. The build backend is `flit_core`; version is dynamic from `erpnext/__init__.py` (`__version__ = "16.63.0"`).

Python runtime dependencies in `pyproject.toml`: `Unidecode`, `barcodenumber`, `rapidfuzz`, `holidays`, `googlemaps`, `plaid-python`, `python-youtube`, `pypng`, `mt-940`, `pdfplumber`, `regex`.

## Local setup (from `README.md`)

```
bench start
bench new-site erpnext.localhost
bench get-app https://github.com/frappe/erpnext
bench --site erpnext.localhost install-app erpnext
# open http://erpnext.localhost:8000/app
```

Docker: `frappe_docker`'s `pwd.yml` (`docker compose -f pwd.yml up -d`, site on port 8080, default user `Administrator`). Production hosting options named in the README: Frappe Cloud, self-hosted Docker.

Useful bench commands: `bench migrate` (applies `erpnext/patches.txt`, see [Patches](components/patches.md)), `bench build --app erpnext` (JS/CSS bundles and the banking SPA via `[tool.bench.assets]`), `bench --site <site> run-tests --app erpnext` / `--module <dotted path>`, `bench --site <site> console`. `erpnext/commands/__init__.py` registers no custom bench commands.

## Front-end builds

| Project | Install and build | Output |
| --- | --- | --- |
| Desk bundles (`erpnext/public`) | Built by `bench build` through Frappe's asset pipeline | `erpnext/public/dist` (git-ignored, excluded from lint) |
| `banking/` (React) | `yarn dev` (Vite with proxy to bench), `yarn build` = `vite build --base=/assets/erpnext/banking/` + copy `index.html` | `erpnext/public/banking/`, `erpnext/www/banking.html` ([Banking app](components/banking-app.md)) |
| `islands/` (Vue) | `yarn dev` = `node build.js --watch`, `yarn build` = `node build.js --production`; needs the sibling `../../frappe/ui` package | Bundles named `erpnext.bom_browser`, `erpnext.project_costing`, `erpnext.project_overview` ([Islands](components/islands.md)) |

## Linting and formatting

`.pre-commit-config.yaml`: trailing whitespace, YAML/JSON/TOML/AST checks, merge-conflict check, no direct commits to `develop`, Prettier for JS/Vue/SCSS, ESLint (v8.44) for JS, and Ruff (import sorter, linter, formatter). Ruff config in `pyproject.toml`: line length 110, target `py310`, tab indentation, double quotes, rules `F E W I UP B RUF` with a documented ignore list. `.flake8`, `.editorconfig`, `.eslintrc`, `erpnext/.stylelintrc` and `.semgrepignore` also exist; the code carries `# nosemgrep: frappe-semgrep-rules...` annotations, so Frappe's Semgrep rules run somewhere (likely in `pr-checks.yml`, not analysed).

The `[tool.frappe.testing.function_type_validation]` section sets `max_module_depth = 1` and skips `erpnext.deprecation_dumpster` for the framework's type-annotation test.

## Tests

Tests sit next to the code as `test_<name>.py` and subclass `ERPNextTestSuite` (`erpnext/tests/utils.py`). Cross-cutting tests are in `erpnext/tests/` (including `test_whitelisted_methods_post_only.py`, `test_zform_loads.py`, `test_perf.py`). `erpnext.tests.bootstrap_test_data` pre-loads shared fixtures (CI runs it once as "Warm up test data").

## CI (GitHub Actions, `.github/workflows/`)

| Workflow | Purpose |
| --- | --- |
| `server-tests-mariadb.yml` | Triggered by PR (when labelled `run CI`, merge-queue branches, or PRs to non-hotfix `version-*`), `repository_dispatch: frappe-framework-change`, manual. A `setup` job builds the bench once (clone frappe, pip, yarn, assets, `reinstall`), warms test data, shuts MariaDB down cleanly, tars the whole bench with the datadir onto a node-local path (`/opt/ci-bench-staging`). A `test` job fans out to 4 shards running `bench --site test_site run-parallel-tests --lightmode --app erpnext --total-builds 4 --build-number N`. Coverage uploaded to Codecov on non-PR runs. |
| `server-tests-postgres.yml` | The same suite against PostgreSQL (contents not analysed). |
| `patch.yml` | Restores the published `erpnext-v14.sql.gz` baseline from the `v14-baseline` release, migrates to `version-15-hotfix`, then to the current ref with Python 3.14, to prove the full patch chain. |
| `assets.yml` | On push to `develop`, `version-15`, `version-16`: reusable workflow `frappe/pilot/.github/workflows/app-assets.yml@develop` pre-builds assets, then `frappe/marketplace/.github/workflows/publish-release.yml@main` opens a marketplace release PR (nightly for `develop`, stable for `chore(release):` commits). |
| `docker-release.yml` | On GitHub release, POSTs a `workflow_dispatch` for `build_stable.yml` on `frappe/frappe_docker` (needs the `CI_PAT` secret). |
| `release.yml`, `initiate_release.yml`, `release_notes.yml` | Release automation (semantic-release; see below). |
| `pr-checks.yml`, `docs-checker.yml`, `labels.yml`, `lock.yml`, `cancel-closed-batch-runs.yml` | PR hygiene (contents not analysed). |
| `generate-pot-file.yml`, `crowdin-actions-update-main-pot.yml`, `sync-hotfix-translations.yml`, `run-hotfix-translation-sync.yml`, `review-translation-changes.yaml` | Translation (POT/Crowdin) pipeline, with helpers in `.github/helper/` (`update_pot_file.sh`, `merge_po_files.py`, `translation.py`, `sync_hotfix_translations.sh`). |
| `build-and-commit-assets.yml`, `run-individual-tests.yml` | Asset commit and targeted test runs (not analysed). |

`.mergify.yml` automates backports (branches like `mergify/bp/version-16-hotfix/pr-NNNN` appear in the git history) and merge queues; `.github/labeler.yml`, `CODEOWNERS`, `.coderabbit.yml` and `.greptile/config.json` configure reviews.

## Branching and versioning

`.releaserc` targets branch `version-16` with the Angular commit convention (`feat`, `fix`, `!` breaking = minor bump), rewrites the version in `erpnext/__init__.py` via `sed`, commits `chore(release): Bumped to Version X.Y.Z` and creates a GitHub release. Development happens on `develop`; stable lines are `version-15`/`version-16` and `-hotfix` branches. Translation files are managed on Crowdin (README links the project).

## Conventions to follow

- Doctype classes keep an auto-generated type block; do not edit it by hand.
- State-changing whitelisted methods should declare `methods=["POST"]`; `erpnext/tests/test_whitelisted_methods_post_only.py` keeps an explicit `POST_ONLY_METHODS` list (bank reconciliation, budget revise, project/task status, `make_work_orders`, tree `add_node` methods, ...) and checks those methods only accept POST. Add new mutating endpoints to that list.
- Do not write GL Entries directly; use `erpnext/accounts/general_ledger.py` (see [Accounts](components/accounts.md)).
- Country-specific behaviour belongs in `erpnext/regional` behind `allow_regional` ([Regional](components/regional.md)).
