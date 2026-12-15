---
title: Glossary
summary: ERPNext and Frappe terms used across the code - DocType, voucher, GL map, SLE, Bin, bundle, CWIP, dimension, repost, island, regional override, and more.
order: 70
sources:
  - erpnext/hooks.py
  - erpnext/controllers
  - erpnext/stock/stock_ledger.py
  - erpnext/accounts/general_ledger.py
---

# Glossary

| Term | Meaning |
| --- | --- |
| **Frappe / bench** | The framework ERPNext runs on and its CLI. ERPNext is an "app" installed into a bench site (`bench --site x install-app erpnext`). |
| **DocType** | Declarative entity definition (`<name>.json`) plus a Python controller class. Tables are named `tab<DocType>`. See [Data model](data-model.md). |
| **Single** | A DocType with exactly one record (settings), read with `frappe.get_single_value`. |
| **Child table** | A DocType stored with `parent`/`parenttype`, e.g. `Sales Invoice Item`. |
| **docstatus** | 0 draft, 1 submitted, 2 cancelled. |
| **Voucher** | A submitted document that posts to ledgers (Sales Invoice, Payment Entry, Stock Entry...). Ledger rows carry `voucher_type` and `voucher_no`. |
| **GL Entry / gl_map** | One row of the General Ledger; `gl_map` is the list of dict rows a voucher builds before `make_gl_entries`. |
| **Payment Ledger Entry (PLE)** | Party-level ledger used for outstanding and reconciliation. |
| **SLE** | Stock Ledger Entry, one row per item-warehouse movement. |
| **Bin** | Per item-warehouse aggregate of actual, projected, reserved, ordered and planned quantity. |
| **Perpetual inventory** | Company setting that creates GL entries for stock movements (`is_perpetual_inventory_enabled`). |
| **Repost** | Recomputation of stock valuation (`Repost Item Valuation`) or of accounting ledgers (`Repost Accounting Ledger`, `Repost Payment Ledger`) after a backdated or edited voucher. |
| **Serial and Batch Bundle (SABB)** | Document holding the serial/batch numbers of a stock row; replaces older text fields. |
| **Accounting Dimension / Inventory Dimension** | User-defined analytic dimension that adds custom fields to listed doctypes (`accounting_dimension_doctypes`). |
| **Finance Book** | Parallel set of books, used e.g. for separate depreciation schedules per Asset. |
| **CWIP** | Capital Work In Progress: assets whose cost sits in a CWIP account until `available_for_use_date`. |
| **WDV / DDB** | Written Down Value and Double Declining Balance depreciation methods. |
| **Asset Capitalization** | Voucher that consumes stock, assets and services to create or enlarge a (composite) asset. |
| **BOM** | Bill of Materials; **BOM Creator** builds multi-level BOMs; **BOM Update Log** batches replace/cost updates. |
| **Work Order / Job Card** | Production order and its per-operation work records on a workstation. |
| **Production Plan / MPS / MRP** | Planning documents and the Master Production Schedule / Material Requirements Planning report. |
| **Subcontracting (inward / outward)** | Outward: raw material sent to a supplier who returns finished goods. Inward: a customer supplies material and the company manufactures. |
| **Blanket Order** | Standing agreement with a quantity cap that orders draw against. |
| **Material Request (MR)** | Internal request to purchase, transfer or manufacture. |
| **Landed Cost Voucher (LCV)** | Allocates extra costs (freight, duties) to received items' valuation. |
| **Pricing Rule / Promotional Scheme** | Price/discount rules applied by `get_item_details`. |
| **Mapper (`make_*`)** | Whitelisted function creating a draft target document from a source via `get_mapped_doc` (e.g. `make_delivery_note`). |
| **StatusUpdater** | Controller mixin rolling `per_billed`/`per_delivered`/etc. up from child documents. |
| **Party** | Customer, Supplier, Employee, Shareholder (accounts that carry a party). |
| **POS Invoice / Consolidated Invoice** | Retail invoice captured at the till; merged into one Sales Invoice at POS Closing. |
| **SLA** | Service Level Agreement applied to Issues (or any enabled doctype) via a wildcard validate hook. |
| **Island** | Self-contained Vue widget mounted by the desk into a form field or page; see [Islands](components/islands.md). |
| **Banking SPA** | The React app under `banking/`, served at `/banking`. |
| **Regional override** | Country-keyed replacement of a function declared in `regional_overrides` and applied by `erpnext.allow_regional`. |
| **Code-only module** | Module hidden from the module dock and displayed in another module's sidebar (`code_only_modules` in `hooks.py`). |
| **Hotfix branch** | `version-NN-hotfix`; stable-line maintenance branch that receives mergify backports. |
| **TDS / tax withholding** | Tax deducted at source configured by `Tax Withholding Category`. |
| **Dunning** | Overdue-payment reminder document. |
| **Ledger health** | Daily `run_ledger_health_checks` (`erpnext/accounts/utils.py:2779`) with the `Ledger Health` / `Ledger Health Monitor` doctypes; the exact checks were not traced. |
