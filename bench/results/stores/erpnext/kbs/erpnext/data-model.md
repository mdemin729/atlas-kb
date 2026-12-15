---
title: Data model
summary: How ERPNext stores data - doctype JSON as schema, naming, ledger tables (GL, Payment Ledger, Stock Ledger, Bin), core entity relationships, and the migration mechanism.
order: 50
sources:
  - erpnext/accounts/doctype
  - erpnext/stock/doctype
  - erpnext/assets/doctype
  - erpnext/projects/doctype
  - erpnext/manufacturing/doctype
  - erpnext/patches.txt
  - erpnext/hooks.py
---

# Data model

## Storage model

ERPNext defines no SQL schema files. Every entity is a Frappe **DocType**: `erpnext/<module>/doctype/<name>/<name>.json` declares fields, links and permissions, and Frappe creates/syncs the table `tab<DocType Name>` on `bench migrate`. Child tables (e.g. `Sales Invoice Item`) are separate doctypes with `parent`, `parenttype`, `idx`. The Python class beside the JSON carries behaviour; its `# begin: auto-generated types` block is regenerated from the JSON (hooks `export_python_type_annotations = True`). The database is MariaDB or PostgreSQL: CI runs both (`.github/workflows/server-tests-mariadb.yml`, `server-tests-postgres.yml`), and `.github/helper/site_config_mariadb.json` / `site_config_postgres.json` hold the CI site configs. Some reports can read GL Entry/Stock Ledger snapshots from a DuckDB replica (see [Accounts reports](components/accounts-reports.md)).

Document states: `docstatus` 0 draft, 1 submitted, 2 cancelled; submitted documents are immutable except `allow_on_submit` fields. Amendments use `amended_from`. Naming uses naming series such as `ACC-ASS-.YYYY.-` (Asset), `ACC-ADS-.YYYY.-` (Asset Depreciation Schedule), `TS-.YYYY.-` (Timesheet); `naming_series_variables` in hooks registers `FY`, `TFY`, `ABBR`, `MM`, `DD`, `YY`, `YYYY`, `JJJ`, `WW`, resolved by `erpnext.accounts.utils.parse_naming_series_variable`.

## Core entities

```mermaid
erDiagram
    COMPANY ||--o{ ACCOUNT : owns
    COMPANY ||--o{ WAREHOUSE : owns
    ACCOUNT ||--o{ GL_ENTRY : "posted to"
    SALES_INVOICE ||--o{ GL_ENTRY : "voucher_type and voucher_no"
    PAYMENT_ENTRY ||--o{ GL_ENTRY : "voucher_type and voucher_no"
    GL_ENTRY ||--o{ PAYMENT_LEDGER_ENTRY : "party outstanding"
    ITEM ||--o{ BIN : "item_code"
    WAREHOUSE ||--o{ BIN : "warehouse"
    ITEM ||--o{ STOCK_LEDGER_ENTRY : "item_code"
    WAREHOUSE ||--o{ STOCK_LEDGER_ENTRY : "warehouse"
    STOCK_LEDGER_ENTRY }o--o| SERIAL_AND_BATCH_BUNDLE : "serial_and_batch_bundle"
    ITEM ||--o{ BOM : "item"
    BOM ||--o{ WORK_ORDER : "bom_no"
    WORK_ORDER ||--o{ JOB_CARD : "work_order"
    ITEM ||--o{ ASSET : "item_code"
    ASSET ||--o{ ASSET_DEPRECIATION_SCHEDULE : "asset"
    ASSET_DEPRECIATION_SCHEDULE ||--o{ DEPRECIATION_SCHEDULE : "child rows"
    DEPRECIATION_SCHEDULE }o--o| JOURNAL_ENTRY : "journal_entry"
    PROJECT ||--o{ TASK : "project"
    PROJECT ||--o{ TIMESHEET_DETAIL : "project"
    TIMESHEET ||--o{ TIMESHEET_DETAIL : "time_logs"
    SALES_ORDER ||--o| PROJECT : "project / sales_order"
```

Relationship names above are taken from field names that appear in the code (for example `GL Entry.voucher_type/voucher_no` in `erpnext/accounts/general_ledger.py`, `Asset Depreciation Schedule.asset`, `Depreciation Schedule.journal_entry` in `erpnext/assets/doctype/asset/depreciation.py`, `Job Card.work_order`, `Timesheet.time_logs`). Cardinalities are indicative.

## Ledger tables

| Table (DocType) | Purpose | Written by |
| --- | --- | --- |
| `GL Entry` | Double-entry journal; one row per account line, with dimensions, party, `against_voucher`, `is_cancelled`. | `erpnext/accounts/general_ledger.py` only (`make_gl_entries`, `make_reverse_gl_entries`). |
| `Payment Ledger Entry` | Party-level open-item ledger (invoice vs payment references, outstanding). | `create_payment_ledger_entry` in `erpnext/accounts/utils.py`; read by `QueryPaymentLedger`, receivable/payable reports. |
| `Advance Payment Ledger Entry` | Tracks advances against Sales/Purchase Orders. | Payment Entry paths (`repost_advance_payment_ledger`). |
| `Stock Ledger Entry` | Inventory movements with `actual_qty`, `qty_after_transaction`, `valuation_rate`, `stock_value`. | `make_sl_entries` in `erpnext/stock/stock_ledger.py`. |
| `Bin` | Aggregates per item-warehouse (actual, projected, reserved, ordered, planned qty). | `update_bin_qty`, order doctypes' `update_reserved_qty`. A unique constraint was added by patch `v13_0.add_bin_unique_constraint`. |
| `Serial and Batch Bundle` / `Serial and Batch Entry` | Serial and batch assignment per voucher row (replaced older serial/batch fields; see `deprecated_serial_batch.py`). | `erpnext/stock/serial_batch_bundle.py`. |
| `Stock Reservation Entry` | Reserved quantity for Sales Order, Work Order, Subcontracting Order. | Reservation helpers called from Sales Order, Work Order and Subcontracting Order (`reserve_stock`); client dialogs in `erpnext/public/js/stock_reservation.js`. |
| `Account Closing Balance`, `Stock Closing Balance` | Period-closing snapshots (Period Closing Voucher / Stock Closing Entry). | closing doctypes. |

## Hierarchies (nested sets)

NestedSet doctypes maintain `lft`/`rgt`: `Account`, `Cost Center`, `Warehouse`, `Item Group`, `Customer Group`, `Supplier Group`, `Sales Person`, `Territory`, `Department` (the `treeviews` hook), plus `Company`, `Task` and `Quality Procedure`.

## Cross-cutting configuration doctypes (Single)

`Accounts Settings`, `Buying Settings`, `Selling Settings`, `Stock Settings`, `Manufacturing Settings`, `Projects Settings`, `Support Settings`, `CRM Settings`, `Global Defaults`, `POS Settings`, `Stock Reposting Settings`, `Currency Exchange Settings`, `Plaid Settings`, `Video Settings`. `after_install` copies DocField defaults into the first five (`erpnext/setup/install.py:57`).

## Dynamic custom fields

`accounting_dimension_doctypes` (hooks, ~55 entries) lists doctypes that get one custom field per `Accounting Dimension`; `Inventory Dimension` does the same for stock doctypes. Regional setups add custom fields per country (Italy, UAE, US, South Africa) - see [Regional](components/regional.md).

## Migrations

`erpnext/patches.txt` orders ~550 patch modules in `[pre_model_sync]` and `[post_model_sync]` sections (see [Patches](components/patches.md)). Schema changes come from editing the doctype JSON; data changes need a patch. Frappe compatibility is pinned in `pyproject.toml`: `[tool.bench.frappe-dependencies] frappe = ">=16.60.0,<17.0.0"`.

## Retention

`default_log_clearing_doctypes = {"Repost Item Valuation": 60}` clears those logs after 60 days; `BOM Update Log.clear_old_logs` removes "Update Cost" logs older than 90 days by default; `Transaction Deletion Record` deletes company transactions on request.
