---
title: Setup (company, install, setup wizard, masters)
summary: Setup - Company creation and validation, after_install, setup wizard, exchange-rate resolution, Authorization Rules, Transaction Deletion Record, demo data, boot payload.
order: 210
sources:
  - erpnext/setup
  - erpnext/startup
  - erpnext/domains
---

# Setup (company, install, setup wizard, masters)

`erpnext/setup/` (about 170 files) combines organisation master data with the code that runs when ERPNext is installed on a site, plus the exchange-rate lookup (`erpnext/setup/utils.py`) that the rest of the app calls.

## Installation path

```mermaid
sequenceDiagram
    participant bench as bench install-app
    participant hooks as hooks.py
    participant inst as setup/install.py
    participant wiz as setup_wizard.py
    participant fx as install_fixtures.py
    participant co as Company
    participant reg as regional setup
    bench->>hooks: after_install and after_app_install
    hooks->>inst: after_install
    inst->>inst: roles, defaults, custom fields, role profiles, navbar, print formats
    bench->>wiz: get_setup_stages when the user finishes the wizard
    wiz->>fx: stage_fixtures then install(country)
    wiz->>fx: setup_company then install_company(args)
    fx->>co: insert Fiscal Year then Company
    co->>co: on_update creates accounts, warehouses, cost center, departments
    co->>reg: install_country_fixtures(company, country)
    wiz->>fx: setup_defaults then install_defaults(args)
    wiz->>wiz: capture_user_persona telemetry
```

- `hooks.py` wires `after_install = "erpnext.setup.install.after_install"`, `after_app_install` / `after_app_uninstall`, `setup_wizard_requires = "assets/erpnext/js/setup_wizard.js"` and `setup_wizard_stages = "erpnext.setup.setup_wizard.setup_wizard.get_setup_stages"`.
- `after_install` (`erpnext/setup/install.py:21`) runs, in order: the `Analytics` role, `set_single_defaults` (copies `DocField` defaults into Accounts, Print, Buying, Selling and Stock Settings, errors swallowed, then sets the Currency Exchange Settings provider to `frankfurter.dev - v2`), `setup_repost_defaults` (fills `Accounts Settings.repost_allowed_types` from the `repost_allowed_doctypes` hook), custom fields (Print Settings, UTM Campaign, Address `tax_category` and `is_your_company_address` at permlevel 1, Contact `is_billing_contact`, a `company` link on Email Account and Communication), Address permissions (`setup_company_address_permissions`: only System Manager and Accounts Manager may mark a company address), `add_all_roles_to("Administrator")`, Success Actions, Incoterms, the five default Role Profiles (Inventory, Manufacturing, Accounts, Sales, Purchase), session default for Company, navbar help items, `app_name`, `desk_access = 0` for the Customer and Supplier roles, the default `Assembly` Operation, pegged currencies (AED, BHD, JOD, OMR, QAR, SAR against USD), default print formats (`<Doctype> Classic`) on eight transaction doctypes, two Letter Heads (`erpnext/accounts/letterhead`), `toggle_hidden_fields`, then `frappe.db.commit()`.
- `after_app_install` / `after_app_uninstall` react only to the separate **crm** app: installing it calls `remove_allowed_users_on_crm_install`, uninstalling it disables Frappe CRM data synchronisation (`erpnext/crm/frappe_crm_api.py`, see [CRM](crm.md)).
- `get_setup_stages` (`erpnext/setup/setup_wizard/setup_wizard.py:12`) defines four stages: basics (`install_fixtures.install(country)`), company (`install_company`), recommended settings (`install_defaults`), and `capture_user_persona`, which sends the persona answers (implementing for, company size, industry, current system, chosen modules, country, language) through `frappe.utils.telemetry.capture("user_persona_submitted", "erpnext", ...)`. `setup_complete` runs the first three stages programmatically.
- `install_fixtures.py` (`erpnext/setup/setup_wizard/operations/`): `install` (line 325) loads preset records (`get_preset_records`), text-file lists (designations, sales stages, industry types, UTM sources, sales partner types), a Dispatch Notification Email Template, Supplier Scorecard defaults, address templates, selling/buying defaults (e.g. `sales_update_frequency = "Daily"`, `cust_master_name = "Customer Name"`), UOM and UOM conversion data from `setup_wizard/data/*.json`, and Item Variant Settings. `install_company` inserts a Fiscal Year and a Company with `enable_perpetual_inventory = 1` and `create_chart_of_accounts_based_on = "Standard Template"`. `install_defaults` creates the Standard Buying and Standard Selling Price Lists, sets Global Defaults (default company, currency, country), Stock Settings (`valuation_method = "FIFO"`, `item_naming_by = "Item Code"`, `stock_uom = "Nos"`, `auto_indent`) and optionally a bank account under the company's Bank group. `taxes_setup.py` with `erpnext/setup/setup_wizard/data/country_wise_tax.json` supplies tax templates per country and `erpnext/setup/setup_wizard/data/dashboard_charts.py` seeds charts.

## Company

`Company(NestedSet)` (`erpnext/setup/doctype/company/company.py:35`).

- `validate` (line 177) checks default terms, abbreviation (derived from initials, unique across companies), currency (cannot change after transactions), default accounts and warehouses (not group, same company, disabled only if changed, in-transit must be a Transit warehouse), chart of accounts input, perpetual inventory, provisional accounts, country change, parent company, reporting currency, pending reposts, and two immutability rules: the company valuation method cannot change when Stock Ledger Entries exist for items without their own method, and item-wise inventory accounts cannot be toggled when SLEs exist under perpetual inventory.
- `on_update` (line 429) is where a new company becomes usable. If the company has no Accounts it syncs Financial Report Templates and calls `create_default_accounts` (`create_charts`, then sets default receivable/payable accounts) and `create_default_warehouses` (All Warehouses group, Stores, Work In Progress, Finished Goods, Goods In Transit as a Transit warehouse). It then creates the default cost center, calls `install_country_fixtures` and `setup_taxes_and_charges` when the country changed, creates departments, sets default accounts and the Mode of Payment account for the default cash account, enables the default currency, and rebuilds the tree when the parent company changed. `install_country_fixtures` (line 965) imports `erpnext.regional.<country>.setup.setup(company, False)`; a missing module is ignored but any other error throws "Failed to setup defaults for country" (see [Regional](regional.md)).
- Dashboard figures: `update_company_current_month_sales` sums submitted non-opening Sales Invoice `base_grand_total` for the current month; `cache_companies_monthly_sales_history` (`daily_maintenance`) refreshes `sales_monthly_history` and `transactions_annual_history` for each company and the current-month total depending on Selling Settings `sales_update_frequency` (Daily, or Monthly on the 1st; "Each Transaction" updates on Sales Invoice submit instead).
- `create_transaction_deletion_request` (POST, System Manager only, with a delete permission check on the company) creates, fills and submits a Transaction Deletion Record.

## Transaction Deletion Record

`TransactionDeletionRecord` (`erpnext/setup/doctype/transaction_deletion_record/transaction_deletion_record.py:111`) deletes a company's transactions as a chain of background tasks, in this order (`task_to_internal_method_map`): Delete Leads and Addresses, Reset Company Values, Clear Notifications, Initialize Summary Table, Delete Transactions, Delete Bins. Each task is enqueued on the `long` queue (or run inline when `process_in_single_transaction` is set, as the demo-data cleanup does) and enqueues the next; a failure rolls back, stores `error_log`, sets status `Failed`, and `start_deletion_tasks` can retry a failed record. Only one record may be queued or running at all (`before_submit`, `is_deletion_doc_running`; the `company` argument is ignored). A *To Delete* list (`generate_to_delete_list`, also exportable and importable as CSV) decides which doctypes with a Company link are cleared; `get_doctypes_to_be_ignored` keeps masters (Account, Cost Center, Warehouse, Customer, Supplier, Employee, BOM, Pricing Rule, ...) plus anything listed in the `company_data_to_be_ignored` hook, and the protected core doctypes and all single doctypes can never be deleted. Batch quantities are recalculated after deleting stock transactions and Bins are rebuilt. While running, a Redis flag per doctype (`deletion_running_doctype:<doctype>`, set by `_set_deletion_cache`) makes the wildcard `validate` hook `check_for_running_deletion_job` reject saves of *those doctypes only* (ledger entries and protected doctypes are exempt), not every write.

## Authorization Rules

`AuthorizationControl.validate_approving_authority` (`erpnext/setup/doctype/authorization_control/authorization_control.py:163`) is called in `on_submit` of orders, invoices and receipts (Sales Invoice, Purchase Receipt and Delivery Note show it). It returns immediately when no `Authorization Rule` exists. Otherwise it computes the document's average discount (from base price-list rate versus base rate and the document discount), then evaluates rules in three passes of decreasing specificity: rules for the current user, rules for any of the user's roles, then global rules (a `based_on` already matched by a more specific pass is dropped, except item-wise and item-group-wise discount rules). `based_on` is one of Grand Total, Average Discount, Customerwise Discount, Itemwise Discount, Item Group wise Discount. Company-specific rules are tried first and rules without a company are the fallback. If the highest applicable rule's approver is neither the current user nor one of the user's roles, it throws "Not authorized since ... exceeds limits".

## Exchange rates

`get_exchange_rate(from_currency, to_currency, transaction_date, args)` (`erpnext/setup/utils.py:101`, whitelisted) resolves a rate in this order: same currency returns 1; the latest `Currency Exchange` record on or before the date (restricted to `for_buying` / `for_selling` when asked, and, unless Accounts Settings `allow_stale` is on, newer than `stale_days`); the inverse of the opposite-direction record; `0.0` if `Currency Exchange Settings` is disabled; pegged-currency rates when `allow_pegged_currencies_exchange_rates` is on (`get_pegged_rate` handles both-pegged, one-pegged cases); otherwise an HTTP call to the configured provider (`api_endpoint`, `req_params`, `result_key`; only system users may trigger it; result cached in Redis for 6 hours; rate must be positive and finite). Any failure is logged, a message asks for a manual Currency Exchange record, and `0.0` is returned.

## Masters

| Group | Doctypes |
| --- | --- |
| Organisation | `Company` (NestedSet), `Branch`, `Department`, `Designation`, `Employee` (+ education, work history), `Employee Group`, `Holiday List` / `Holiday`, `Driver`, `Vehicle` |
| Trade structure | `Customer Group`, `Supplier Group`, `Item Group`, `Territory`, `Sales Person`, `Sales Partner`, `Brand`, `Incoterm`, `UOM`, `UOM Conversion Factor`, `Party Type`, `Terms and Conditions`, `Currency Exchange`, `Website Item Group` |
| Control | `Authorization Rule` / `Authorization Control`, `Global Defaults`, `Quotation Lost Reason`, `Target Detail` |
| Housekeeping | `Email Digest` (`send` daily, with `quotes.py`), `Transaction Deletion Record` (+ items), `Company` helpers |

Other behaviours wired in `hooks.py`: `Territory` restricts customer territory permissions on every migrate (`after_migrate = ...restrict_customer_territory_permissions`); `Employee` has `has_upload_permission` and `validate_employee_role` on `User.validate`; `Terms and Conditions.set_terms` runs on `validate` of 11 sales/purchase doctypes.

`Email Digest` (`email_digest.py:33`) renders a per-recipient HTML digest of selected cards: income, expenses, bank and credit balance, payables, invoiced amount, orders to bill/deliver/receive, plus ToDo, calendar, issue and project lists; financial cards are only shown to eligible recipients (`can_receive_financial_cards`).

## Demo data

The company named in `Global Defaults.demo_company` marks demo data. The navbar action "Delete Demo Data" (condition `frappe.boot.sysdefaults.demo_company`) calls the client function `erpnext.demo.clear_demo` (`erpnext/public/js/utils/demo.js`), which calls `erpnext.setup.demo.clear_demo_data` (System Manager only): it creates and submits a Transaction Deletion Record in single-transaction mode for the demo company, deletes the master records listed in `demo_master_doctypes` (read from `erpnext/setup/demo_data/<Doctype>.json`, in reverse order), and deletes the company. Failure rolls back and asks the user to delete the company manually.

## Startup and domains

- `erpnext/startup/boot.py` `boot_session` (for non-Guest users) adds page info for the tree views, a set of `sysdefaults` flags read from Selling, Accounts, Buying, Stock and Manufacturing Settings (e.g. `allow_stale`, `over_billing_allowance`, `enable_operations_and_job_cards`, `demo_company`, `repost_allowed_doctypes`), the party account types, the current fiscal year, and **every company** with a few fields (`BOOT_COMPANY_FIELDS`), enriched with ledger defaults only where the user can read Company; disabled default price lists are removed from the defaults. `bootinfo` adds the user's Employee. They are wired as `boot_session` and `extend_bootinfo` in `hooks.py`.
- `erpnext/startup/notifications.py` `get_notification_config` lists per-doctype open-count filters (Issue, Task, Lead, Sales Order, Work Order, ...), adds `{"docstatus": 0}` for every other submittable doctype, and a Company monthly sales target. It still names a few HealthCare/HR doctypes (Lab Test, Leave Application, Patient Appointment) that are not defined in this repository. `filters.py` registers a `fiscal year` filter for date fields that depends on `company`.
- `erpnext/domains/{distribution,manufacturing,retail,services}.py` each define a `data` dict for Frappe's domains feature (for example `retail.py` lists desktop icons, a `Stock Settings.show_barcode_field` value and `default_portal_role = "Customer"`).
