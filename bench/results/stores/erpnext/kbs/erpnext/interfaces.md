---
title: Interfaces (provided and consumed)
summary: Everything crossing the ERPNext boundary - whitelisted API methods, website routes, realtime events, hook extension points, scheduled jobs, packages, databases, third-party APIs and CI/config secrets.
order: 20
sources:
  - erpnext/hooks.py
  - pyproject.toml
  - banking/package.json
  - islands/package.json
  - erpnext/accounts/doctype/bank_reconciliation_tool/bank_reconciliation_tool.py
  - erpnext/projects/doctype/project/costing/project_costing.py
  - erpnext/accounts/doctype/currency_exchange_settings/currency_exchange_settings.py
  - erpnext/erpnext_integrations/doctype/plaid_settings/plaid_settings.py
  - .github/workflows
provides:
  - kind: package
    name: "erpnext"
    note: Frappe app (Python package, flit build, version in erpnext/__init__.py)
  - kind: service
    name: "frappe/erpnext-worker"
    note: Docker image referenced by the README badge; built in frappe/frappe_docker, triggered by docker-release.yml
  - kind: http-endpoint
    name: "GET /banking/{app_path}"
    note: Host page of the React banking SPA (website_route_rules)
  - kind: http-endpoint
    name: "POST /api/method/erpnext.www.banking.get_context_for_dev"
    note: Developer-mode boot data for the Vite dev server
  - kind: http-endpoint
    name: "GET /api/method/erpnext.accounts.doctype.bank_reconciliation_tool.bank_reconciliation_tool.get_bank_transactions"
  - kind: http-endpoint
    name: "GET /api/method/erpnext.accounts.doctype.bank_reconciliation_tool.bank_reconciliation_tool.get_linked_payments"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.accounts.doctype.bank_reconciliation_tool.bank_reconciliation_tool.reconcile_vouchers"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.accounts.doctype.bank_reconciliation_tool.bank_reconciliation_tool.create_payment_entry_and_reconcile"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.accounts.doctype.bank_reconciliation_tool.bank_reconciliation_tool.create_bank_entry_and_reconcile"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.accounts.doctype.bank_reconciliation_tool.bank_reconciliation_tool.create_internal_transfer"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.accounts.doctype.bank_transaction.bank_transaction.unreconcile_transaction"
  - kind: http-endpoint
    name: "GET /api/method/erpnext.accounts.doctype.bank_statement_import_log.bank_statement_import_log.get_statement_details"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.accounts.doctype.bank_statement_import_log.bank_statement_import_log.update_column_mapping"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.accounts.doctype.bank_transaction_rule.bank_transaction_rule.run_rule_evaluation"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.erpnext_integrations.doctype.plaid_settings.plaid_settings.add_bank_accounts"
  - kind: http-endpoint
    name: "GET /api/v2/method/erpnext.projects.doctype.project.costing.project_costing.get_project_costing"
  - kind: http-endpoint
    name: "GET /api/v2/method/erpnext.projects.doctype.project.costing.accounts.get_project_accounts"
  - kind: http-endpoint
    name: "GET /api/method/erpnext.projects.doctype.project.project_overview.get_project_overview"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.projects.doctype.project.costing.project_budgets.create_project_budget"
  - kind: http-endpoint
    name: "GET /api/v2/method/erpnext.manufacturing.page.bom_browser.bom_browser.get_bom_tree"
  - kind: http-endpoint
    name: "GET /api/method/erpnext.selling.page.point_of_sale.point_of_sale.get_items"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.selling.page.point_of_sale.point_of_sale.create_opening_voucher"
  - kind: http-endpoint
    name: "GET /api/method/erpnext.selling.doctype.sales_order.sales_order.make_delivery_note"
  - kind: http-endpoint
    name: "GET /api/method/erpnext.selling.doctype.sales_order.sales_order.make_sales_invoice"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.selling.doctype.sales_order.sales_order.make_work_orders"
  - kind: http-endpoint
    name: "GET /api/method/erpnext.buying.doctype.purchase_order.purchase_order.make_purchase_receipt"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.support.doctype.issue.issue.make_issue_from_communication"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.crm.doctype.lead.lead.make_lead_from_communication"
  - kind: http-endpoint
    name: "POST /api/method/erpnext.utilities.bulk_transaction.transaction_processing"
  - kind: http-endpoint
    name: "GET /orders"
    note: Customer portal list (also /quotations, /invoices, /shipments, /addresses, /timesheets, /material-requests, /project, /tasks, /boms)
  - kind: http-endpoint
    name: "GET /purchase-orders"
    note: Supplier portal list (also /rfq, /supplier-quotations, /purchase-invoices)
  - kind: http-endpoint
    name: "GET /book_appointment"
    note: Public appointment booking page (erpnext/www/book_appointment)
  - kind: topic
    name: "show_call_popup"
    note: Frappe realtime event published by Call Log
  - kind: topic
    name: "closing_process_complete"
    note: Realtime event from POS Invoice Merge Log
  - kind: topic
    name: "data_import_refresh"
    note: Realtime event from Bank Statement Import
  - kind: topic
    name: "ledger_merge_refresh"
    note: Realtime event from Ledger Merge
  - kind: datastore
    name: "tabGL Entry"
    note: General ledger table; written only via erpnext/accounts/general_ledger.py
  - kind: datastore
    name: "tabPayment Ledger Entry"
  - kind: datastore
    name: "tabStock Ledger Entry"
  - kind: datastore
    name: "tabBin"
  - kind: other
    name: "regional_overrides"
    note: Hook other apps may extend to replace functions per country (erpnext.allow_regional)
  - kind: other
    name: "financial_report_template_methods"
    note: Hook listing methods that Custom API rows of a Financial Report Template may call
  - kind: other
    name: "get_matching_queries"
    note: Hook for extra bank-reconciliation matching queries
  - kind: other
    name: "bank_reconciliation_doctypes"
    note: Hook listing doctypes reconcilable against Bank Transactions
  - kind: other
    name: "accounting_dimension_doctypes"
    note: Hook listing doctypes that receive accounting-dimension custom fields
consumes:
  - kind: package
    name: "frappe"
    note: Framework, pinned ">=16.60.0,<17.0.0" in pyproject.toml
  - kind: package
    name: "Unidecode"
  - kind: package
    name: "barcodenumber"
  - kind: package
    name: "rapidfuzz"
  - kind: package
    name: "holidays"
  - kind: package
    name: "googlemaps"
  - kind: package
    name: "plaid-python"
  - kind: package
    name: "python-youtube"
  - kind: package
    name: "pypng"
  - kind: package
    name: "mt-940"
  - kind: package
    name: "pdfplumber"
  - kind: package
    name: "regex"
  - kind: package
    name: "react"
    note: banking/ SPA
  - kind: package
    name: "react-router"
  - kind: package
    name: "frappe-react-sdk"
  - kind: package
    name: "jotai"
  - kind: package
    name: "@tanstack/react-table"
  - kind: package
    name: "tailwindcss"
  - kind: package
    name: "vite"
  - kind: package
    name: "vue"
    note: islands/ project
  - kind: package
    name: "vue-router"
  - kind: package
    name: "frappe-ui"
  - kind: package
    name: "@framework/ui"
    note: Linked from ../../frappe/ui (sibling Frappe checkout), not from a registry
  - kind: datastore
    name: "mariadb"
    note: Primary database (also PostgreSQL, see site_config_postgres.json)
  - kind: datastore
    name: "postgres"
  - kind: datastore
    name: "redis"
    note: Cache and queues provided by the bench (not configured in this repo)
  - kind: datastore
    name: "duckdb"
    note: Optional snapshot replica read by Trial Balance and Stock Balance snapshot reports
  - kind: http-endpoint
    name: "GET api.frankfurter.dev/v2/rate/{from_currency}/{to_currency}"
    note: Default exchange-rate provider ("frankfurter.dev - v2")
  - kind: http-endpoint
    name: "GET api.frankfurter.dev/v1/{transaction_date}"
  - kind: http-endpoint
    name: "GET api.frankfurter.app/{transaction_date}"
  - kind: http-endpoint
    name: "GET api.exchangerate.host/convert"
    note: Needs an access key in Currency Exchange Settings
  - kind: service
    name: "plaid"
    note: Plaid API via plaid-python plus cdn.plaid.com Link script
  - kind: service
    name: "youtube"
    note: YouTube Data API via python-youtube (Video doctype)
  - kind: service
    name: "frappe/frappe_docker"
    note: GitHub workflow dispatch build_stable.yml, from docker-release.yml
  - kind: service
    name: "ghcr.io/frappe/erpnext-ci-mariadb"
    note: CI container image (py3.14-node24-mariadb11.8)
  - kind: other
    name: "frappe.www.contact.send_message"
    note: Whitelisted Frappe method overridden by erpnext.templates.utils.send_message
---

# Interfaces (provided and consumed)

ERPNext is a Frappe app, so most of its surface is *implicit*: every doctype gets Frappe's generic REST (`/api/resource/<DocType>`), desk forms and permission model for free. The tables below list what ERPNext code defines explicitly. Whitelisted methods are reachable at `/api/method/<dotted.path>` and, for v2, `/api/v2/method/<dotted.path>`; the lists are representative for methods (hundreds exist; the `@frappe.whitelist` decorators are the source of truth) and complete for routes, hooks, realtime events and external services.

## Provides

| Kind | Name | Details | Evidence |
| --- | --- | --- | --- |
| package | `erpnext` | Python app installed with `bench get-app` + `install-app`; version `16.63.0`. | `pyproject.toml`, `erpnext/__init__.py:10` |
| service | `frappe/erpnext-worker` | Container image whose pulls are shown in the README; build lives in `frappe_docker`. | `README.md`, `.github/workflows/docker-release.yml` |
| http-endpoint | `GET /banking/{app_path}` | Serves `erpnext/www/banking.html`, the React SPA. | `erpnext/hooks.py:260`, `erpnext/www/banking.py` |
| http-endpoint | `POST /api/method/erpnext.www.banking.get_context_for_dev` | Boot payload, only when `developer_mode`. | `erpnext/www/banking.py:46` |
| http-endpoint | Bank reconciliation methods (`get_bank_transactions`, `get_linked_payments`, `reconcile_vouchers`, `create_payment_entry_and_reconcile`, `create_bank_entry_and_reconcile`, `create_internal_transfer`, `create_bulk_*`, `update_clearance_date`, `clear_clearing_date`, `auto_reconcile_vouchers`) | Under `erpnext.accounts.doctype.bank_reconciliation_tool.bank_reconciliation_tool`; mutating ones are POST. | `erpnext/accounts/doctype/bank_reconciliation_tool/bank_reconciliation_tool.py` |
| http-endpoint | `unreconcile_transaction`, `unreconcile_transaction_entry`, `get_doctypes_for_bank_reconciliation` | Under `...bank_transaction.bank_transaction`. | `erpnext/accounts/doctype/bank_transaction/bank_transaction.py:365-401` |
| http-endpoint | Statement import methods (`get_statement_details`, `update_pdf_tables`, `reextract_pdf_table`, `set_pdf_table_header`, `update_column_mapping`, `set_header_index`) | Under `...bank_statement_import_log.bank_statement_import_log`. | `erpnext/accounts/doctype/bank_statement_import_log/bank_statement_import_log.py:1201-1385` |
| http-endpoint | `run_rule_evaluation` | Bank Transaction Rule evaluation. | `erpnext/accounts/doctype/bank_transaction_rule/bank_transaction_rule.py:258` |
| http-endpoint | Plaid methods (`get_plaid_configuration`, `add_institution`, `add_bank_accounts`, `enqueue_synchronization`, `get_link_token_for_update`, `update_bank_account_ids`) | POST. | `erpnext/erpnext_integrations/doctype/plaid_settings/plaid_settings.py` |
| http-endpoint | `get_project_costing`, `get_project_accounts`, `get_ledger_entries`, `get_project_invoices` (GET); `get_project_overview`; `create_project_budget` (POST), `get_project_budgets`, `get_budget_defaults`, `get_budget_periods` | Project tab APIs, access checked with `check_access`. | `erpnext/projects/doctype/project/costing/*.py`, `erpnext/projects/doctype/project/project_overview.py:39` |
| http-endpoint | `get_bom_tree` | BOM browser (GET from the island) and BOM Creator. | `erpnext/manufacturing/page/bom_browser/bom_browser.py`, `islands/src/bom_browser/api.js` |
| http-endpoint | POS methods (`get_items`, `check_opening_entry`, `create_opening_voucher`, `get_past_order_list`, `get_pos_profile_data`, `set_customer_info`, ...) | Point of Sale page. | `erpnext/selling/page/point_of_sale/point_of_sale.py` |
| http-endpoint | Sales Order mappers and actions (`make_delivery_note`, `make_sales_invoice`, `make_material_request`, `make_purchase_order`, `make_work_orders` POST, `make_production_plan`, `make_project`, `create_pick_list`, `make_subcontracting_inward_order`, `update_status` POST, `close_or_unclose_sales_orders` POST) | Document-mapping API. | `erpnext/selling/doctype/sales_order/sales_order.py` |
| http-endpoint | `make_purchase_receipt`, `make_purchase_invoice`, `make_subcontracting_order`, `make_inter_company_sales_order` | Purchase Order mappers. | `erpnext/buying/doctype/purchase_order/purchase_order.py:900-1120` |
| http-endpoint | `make_issue_from_communication` (POST), `make_lead_from_communication` (POST), `make_opportunity_from_communication` | Convert a Communication into Issue / Lead / Opportunity. | `erpnext/support/doctype/issue/issue.py:394`, `erpnext/crm/doctype/lead/lead.py:523`, `erpnext/crm/doctype/opportunity/opportunity.py:757` |
| http-endpoint | `transaction_processing` (POST), `retry` (POST) | Bulk transaction processing. | `erpnext/utilities/bulk_transaction.py:9,75` |
| http-endpoint | `reset_service_level_agreement` (POST), `get_service_level_agreement_filters` | SLA API. | `erpnext/support/doctype/service_level_agreement/service_level_agreement.py:451,835` |
| http-endpoint | Controller queries (`erpnext.controllers.queries.*`, about 28 link-search functions) and `erpnext.controllers.accounts_controller` helpers | Link-field search and form helpers. | `erpnext/controllers/queries.py`, `erpnext/controllers/accounts_controller.py` |
| http-endpoint | Overridden core method `frappe.www.contact.send_message` and `erpnext.accounts.doctype.accounting_dimension.accounting_dimension.get_dimensions` | Replaced through `override_whitelisted_methods`. | `erpnext/hooks.py:95` |
| http-endpoint | Portal routes `/orders`, `/orders/<path:name>`, `/invoices`, `/quotations`, `/shipments`, `/purchase-orders`, `/purchase-invoices`, `/supplier-quotations`, `/rfq`, `/addresses`, `/boms`, `/timesheets`, `/material-requests`, `/project`, `/tasks` | `website_route_rules`; menu in `standard_portal_menu_items` (Customer/Supplier roles). | `erpnext/hooks.py:163-340` |
| http-endpoint | `GET /book_appointment`, `GET /support` | Public pages. | `erpnext/www/book_appointment/index.py`, `erpnext/www/support/index.py` |
| topic | `show_call_popup` | Realtime event from `CallLog`. | `erpnext/telephony/doctype/call_log/call_log.py:142` |
| topic | `closing_process_complete`, `processing_merge_logs` | POS closing progress. | `erpnext/accounts/doctype/pos_invoice_merge_log/pos_invoice_merge_log.py:663,732` |
| topic | `data_import_refresh`, `ledger_merge_refresh` | Progress for bank statement import and ledger merge. | `erpnext/accounts/doctype/bank_statement_import/bank_statement_import.py:310`, `erpnext/accounts/doctype/ledger_merge/ledger_merge.py:98` |
| datastore | `tabGL Entry`, `tabPayment Ledger Entry`, `tabStock Ledger Entry`, `tabBin` | Owned ledger tables other apps read. | `erpnext/accounts/general_ledger.py`, `erpnext/stock/stock_ledger.py` |
| other | Hook extension points `regional_overrides`, `financial_report_template_methods`, `get_matching_queries`, `bank_reconciliation_doctypes`, `accounting_dimension_doctypes`, `repost_allowed_doctypes`, `data_import_providers`, `naming_series_variables` | Consumed by other Frappe apps via `frappe.get_hooks`. | `erpnext/hooks.py` |
| other | Doc events listeners on Frappe core: wildcard `validate` (SLA apply, transaction deletion guard, company validation), `User`, `Communication`, `Contact`, `Address`, `Event`, `Integration Request` | Behaviour added to documents ERPNext does not own. | `erpnext/hooks.py:429-529` |
| cli | none | `erpnext/commands/__init__.py` defines an empty `commands` list. | `erpnext/commands/__init__.py:11` |

### Scheduled jobs (from `scheduler_events` in `erpnext/hooks.py`)

| Schedule | Jobs |
| --- | --- |
| cron `0/15 * * * *` | `bom_update_log.resume_bom_cost_update_jobs`, `repost_item_valuation.run_parallel_reposting` |
| hourly | `project.hourly_reminder`, `service_level_agreement.fail_overdue_agreements` |
| hourly_maintenance | `appointment.handle_expired_unverified_appointments`, `repost_item_valuation.repost_entries`, `utilities.bulk_transaction.retry`, `project.collect_project_status`, `project.project_status_update_reminder`, `plaid_settings.automatic_synchronization`, `video.update_youtube_data`, `bank_transaction_rule.scheduler_run_rule_evaluation` |
| daily_maintenance | 29 jobs including `issue.auto_close_tickets`, `opportunity.auto_close_opportunity`, `accounts_controller.update_invoice_status`, `fiscal_year.auto_create_fiscal_year`, `task.set_tasks_as_overdue`, `supplier_scorecard.refresh_scorecards`, `asset.update_maintenance_status`, `asset.make_post_gl_entry`, `asset.depreciation.post_depreciation_entries`, `quality_review.review`, `quotation.set_expired_status`, `reorder_item.reorder_item`, `process_subscription.create_subscription_process`, `email_digest.send`, `bom_update_tool.auto_update_latest_price_in_all_boms`, `accounts.utils.run_ledger_health_checks` |
| weekly | `accounts.utils.auto_create_exchange_rate_revaluation_weekly`, `stock.stock_ledger_audit.audit_stock_ledger_entries` |
| monthly_long | `accounts.deferred_revenue.process_deferred_accounting`, `accounts.utils.auto_create_exchange_rate_revaluation_monthly` |

## Consumes

| Kind | Name | Details | Evidence |
| --- | --- | --- | --- |
| package | `frappe` | Framework the app is built on, `>=16.60.0,<17.0.0`; used everywhere (`import frappe`). | `pyproject.toml` `[tool.bench.frappe-dependencies]` |
| package | `Unidecode`, `barcodenumber`, `rapidfuzz`, `holidays`, `googlemaps`, `plaid-python`, `python-youtube`, `pypng`, `mt-940`, `pdfplumber`, `regex` | Python runtime dependencies (versions in `pyproject.toml`). | `pyproject.toml` `[project] dependencies` |
| package | `react`, `react-router`, `frappe-react-sdk`, `jotai`, `@tanstack/react-table`, `tailwindcss`, `vite` (and others) | Banking SPA dependencies. | `banking/package.json` |
| package | `vue`, `vue-router`, `frappe-ui`, `vite`, `@framework/ui` (link `../../frappe/ui`) | Islands dependencies. | `islands/package.json` |
| datastore | `mariadb`, `postgres` | Supported databases (CI runs both). | `.github/workflows/server-tests-mariadb.yml`, `.github/workflows/server-tests-postgres.yml`, `.github/helper/site_config_*.json` |
| datastore | `redis` | Bench Redis services (cache, queue); referenced in CI notes about bench processes. | `.github/workflows/patch.yml` |
| datastore | `duckdb` | Snapshot reports call `frappe.database.duckdb.database.get_latest_sync`. | `erpnext/accounts/report/trial_balance/trial_balance.py:620-636` |
| http-endpoint | `GET api.frankfurter.dev/v2/rate/{from_currency}/{to_currency}`, `GET api.frankfurter.dev/v1/{transaction_date}`, `GET api.frankfurter.app/{transaction_date}`, `GET api.exchangerate.host/convert` | Exchange-rate providers selectable in Currency Exchange Settings; protocol `https://` unless `use_http`. Timeout `frappe.conf.currency_exchange_request_timeout` or 10 s. | `erpnext/accounts/doctype/currency_exchange_settings/currency_exchange_settings.py:90-149` |
| service | `plaid` | Plaid API (client id, secret, environment from Plaid Settings) and Plaid Link script `https://cdn.plaid.com/link/v2/stable/link-initialize.js`. | `erpnext/erpnext_integrations/doctype/plaid_settings/plaid_connector.py`, `plaid_settings.js:58` |
| service | `youtube` | YouTube Data API via `pyyoutube.Api`. | `erpnext/utilities/doctype/video/video.py:64` |
| service | `frappe/frappe_docker` | `POST https://api.github.com/repos/frappe/frappe_docker/actions/workflows/build_stable.yml/dispatches` on release; auth via secret `CI_PAT`. | `.github/workflows/docker-release.yml` |
| service | `frappe/pilot` and `frappe/marketplace` reusable workflows | Asset prebuild and marketplace release PRs. | `.github/workflows/assets.yml` |
| service | `ghcr.io/frappe/erpnext-ci-mariadb` | CI image `py3.14-node24-mariadb11.8`. | `.github/workflows/server-tests-mariadb.yml:67` |
| other | `frappe.www.contact.send_message`, `frappe.contacts.doctype.contact.contact.update_contact`, `frappe.geo.country_info.get_translated_dict` | Core Frappe functions overridden or hooked. | `erpnext/hooks.py:96,452,621` |
| other | Frappe `Integration Request` document events | `Integration Request.validate` -> `payment_request.validate_payment`. | `erpnext/hooks.py:510` |

### Configuration and secrets (names only)

| Name | Where | Used for |
| --- | --- | --- |
| `developer_mode` | site config (`frappe.conf`) | Enables `get_context_for_dev`. |
| `currency_exchange_request_timeout` | site config | Exchange-rate HTTP timeout. |
| Plaid Settings: `plaid_client_id`, `plaid_secret`, `plaid_env` | Single doctype | Plaid connector. |
| Currency Exchange Settings: `access_key`, `service_provider`, `use_http` | Single doctype | Exchange-rate API. |
| `VITE_BASE_NAME` (set to `banking` in `banking/.env.production`), `VITE_SOCKET_PORT`, `VITE_SITE_NAME` (read in `banking/src/App.tsx`, set by the dev environment) | Vite env | Banking SPA router base, socket port, site name. |
| `webserver_port` | `sites/common_site_config.json` | Vite dev proxy (`banking/proxyOptions.ts`). |
| `GHCR_USERNAME`, `GHCR_TOKEN`, `CODECOV_TOKEN`, `CI_PAT`, `MARKETPLACE_PR_TOKEN`, `CI_GITHUB_TOKEN` | GitHub Actions secrets | CI image pulls, coverage, docker/marketplace dispatch. |
