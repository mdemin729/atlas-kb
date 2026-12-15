---
title: Banking app (React bank reconciliation SPA)
summary: The banking/ React 19 + Vite single-page app served at /banking for bank reconciliation and statement import, and the whitelisted server methods in erpnext/accounts it calls.
order: 40
sources:
  - banking
  - erpnext/www/banking.py
  - erpnext/accounts/doctype/bank_reconciliation_tool
  - erpnext/accounts/doctype/bank_statement_import_log
  - erpnext/accounts/doctype/bank_transaction
  - erpnext/accounts/doctype/bank_transaction_rule
  - erpnext/erpnext_integrations/doctype/plaid_settings
---

# Banking app (React bank reconciliation SPA)

`banking/` is a standalone front-end project (about 140 files) that is built into `erpnext/public/banking/` and served by Frappe's website router at `/banking/<path>` (`website_route_rules` in `erpnext/hooks.py:260`: `{"from_route": "/banking/<path:app_path>", "to_route": "banking"}`). It replaces the older desk-based Bank Reconciliation Tool UI (`erpnext/public/js/bank-reconciliation-tool.bundle.js` and `erpnext/public/js/bank_reconciliation_tool/` still exist; see [Public client code](public-client.md)).

## Stack

`banking/package.json`: React 19, `react-router` 8, `frappe-react-sdk` (SWR-based API client and socket), `jotai` for state, Tailwind CSS 4 with shadcn-style Radix UI primitives (`banking/src/components/ui/`), `react-hook-form`, TanStack Table/Virtual, `@dnd-kit` (column mapping), `safe-expr-eval` (formula preview for rule amounts), `fuse.js`, `dayjs`/`date-fns`. Build: `vite build --base=/assets/erpnext/banking/` then `copy-html-entry` copies `erpnext/public/banking/index.html` to `erpnext/www/banking.html`. `pyproject.toml` declares this via `[tool.bench.assets]` (`build_dir = "./banking"`, `out_dir = "../erpnext/public/banking"`, `index_html_path = "../erpnext/www/banking.html"`).

## Routes and structure

`banking/src/App.tsx` mounts `FrappeProvider` (site name from `window.frappe.boot.sitename`, socket port from `VITE_SOCKET_PORT`) and a `BrowserRouter`:

| Route | Page (`banking/src/pages/`) |
| --- | --- |
| `/` (index) | `BankReconciliation.tsx` |
| `/statement-importer` | `BankStatementImporterContainer.tsx` -> `BankStatementImporter.tsx` |
| `/statement-importer/:id` | `ViewBankStatementImportLog.tsx` |

It renders only when `window.frappe.boot.user.name` is set and not `Guest`; otherwise the effect redirects to `/login?redirect-to=/banking` (except in dev mode). Feature components are grouped in `banking/src/components/features/`: `BankReconciliation/` (match and reconcile, record payment, bank entry, transfer, unreconcile modals, rule creation, `bankRecAtoms.ts` jotai atoms), `BankStatementImporter/` (`CSV/` and `PDF/` flows with a bbox overlay and table editor), `Settings/` (matching rules, keyboard shortcuts, preferences), `ActionLog/`.

## How the page is bootstrapped

`erpnext/www/banking.py` `get_context` requires a desk user (Guests are redirected to login; website users get a `PermissionError`), embeds the session boot payload (`frappe.sessions.get()`) as JSON with `<script>` fragments stripped, adds the CSRF token and build version. `get_context_for_dev` (POST, `allow_guest=True`) returns the boot data only when `frappe.conf.developer_mode` is true, so the Vite dev server (`banking/proxyOptions.ts` proxies `/app`, `/api`, `/assets`, `/files`, `/private` to the bench webserver port read from `sites/common_site_config.json`) can work without the server-rendered page.

## Server methods called

All calls go through `frappe-react-sdk` to `/api/method/<dotted path>`. Methods referenced from `banking/src`:

| Area | Method |
| --- | --- |
| Reconcile | `erpnext.accounts.doctype.bank_reconciliation_tool.bank_reconciliation_tool.{get_bank_transactions, get_account_balance, get_linked_payments, reconcile_vouchers, get_older_unreconciled_transactions, update_clearance_date, clear_clearing_date}` |
| Create from transaction | `...bank_reconciliation_tool.{create_payment_entry_and_reconcile, create_bulk_payment_entry_and_reconcile, create_bank_entry_and_reconcile, create_bulk_bank_entry_and_reconcile, create_internal_transfer, create_bulk_internal_transfer, search_for_transfer_transaction}` |
| Unreconcile | `erpnext.accounts.doctype.bank_transaction.bank_transaction.{unreconcile_transaction, unreconcile_transaction_entry, get_doctypes_for_bank_reconciliation}` |
| Balances | `erpnext.accounts.doctype.bank_account.bank_account.{get_list, get_closing_balance_as_per_statement, set_closing_balance_as_per_statement}` |
| Statement import | `erpnext.accounts.doctype.bank_statement_import_log.bank_statement_import_log.{get_statement_details, update_pdf_tables, reextract_pdf_table, set_pdf_table_header, update_column_mapping, set_header_index}` |
| Rules | `erpnext.accounts.doctype.bank_transaction_rule.bank_transaction_rule.run_rule_evaluation` |
| Helpers | `erpnext.accounts.party.get_party_account`, `erpnext.accounts.doctype.payment_entry.payment_entry.{get_party_details, get_outstanding_reference_documents}`, `erpnext.accounts.utils.get_fiscal_year`, `erpnext.controllers.queries.get_filtered_dimensions`, `erpnext.www.banking.get_context_for_dev` |

## Server-side logic

- **Matching**: `bank_reconciliation_tool.py` builds per-doctype SQL (`get_bt_matching_query`, `get_pe_matching_query`, `get_je_matching_query`, `get_si_matching_query`, `get_pi_matching_query`) scored by `check_matching`; apps can extend through the `get_matching_queries` hook. `auto_reconcile_vouchers` / `start_auto_reconcile` run it in bulk.
- **Statement import**: `BankStatementImportLog` (`bank_statement_import_log.py`) detects header rows and column mappings heuristically (`detect_header_row`, `detect_column_mapping`, `guess_column_mapping_by_content`), extracts PDF tables with `pdfplumber` (`extract_pdf_tables`, `extract_table_in_bbox`, `render_pdf_pages`), and parses MT940 using the `mt-940` package (declared in `pyproject.toml`; the parse call itself is not traced here). `check_for_conflicts` guards overlapping date ranges per bank account.
- **Rules**: `BankTransactionRule` validates amount formulas (`validate_amount_formula`) and evaluates rules over unreconciled transactions; `scheduler_run_rule_evaluation` runs hourly (maintenance queue) and the regex conditions rely on the `regex` package for timeouts.
- **Plaid sync**: `erpnext/erpnext_integrations/doctype/plaid_settings/plaid_settings.py` links banks through Plaid Link (`add_institution`, `add_bank_accounts`) and creates Bank Transactions (`sync_transactions`, `new_bank_transaction`); `automatic_synchronization` runs hourly. The connector (`plaid_connector.py`) uses `plaid.Client` with the client id/secret stored in Plaid Settings.

## Things to remember

- Because the SPA is behind a website route, changing the base path means touching `hooks.py`, `vite build --base`, and `banking/.env.production`.
- Cached assets: `build_dir`/`out_dir` are consumed by `bench build`; the `.github/workflows/assets.yml` and `build-and-commit-assets.yml` workflows exist for asset builds (contents not analysed here).
