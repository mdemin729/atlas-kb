---
title: Runtime flows
summary: Sequence diagrams for the main ERPNext scenarios - order-to-cash, procure-to-pay, stock posting and reposting, manufacturing, depreciation, bank reconciliation, project costing tab, SLA application.
order: 40
sources:
  - erpnext/selling/doctype/sales_order/sales_order.py
  - erpnext/accounts/doctype/sales_invoice/sales_invoice.py
  - erpnext/accounts/general_ledger.py
  - erpnext/stock/stock_ledger.py
  - erpnext/stock/doctype/repost_item_valuation/repost_item_valuation.py
  - erpnext/manufacturing/doctype/work_order/work_order.py
  - erpnext/assets/doctype/asset/depreciation.py
  - erpnext/accounts/doctype/bank_reconciliation_tool/bank_reconciliation_tool.py
  - erpnext/projects/doctype/project/costing/project_costing.py
  - erpnext/support/doctype/service_level_agreement/service_level_agreement.py
---

# Runtime flows

ERPNext runs inside the Frappe framework (see [Architecture](architecture.md)): there is no standalone server process of its own. Flows below are document-lifecycle chains triggered by form actions, scheduler jobs or REST calls. Every arrow named `make_*` is a whitelisted mapper that builds a draft target document from a source.

## 1. Order to cash

```mermaid
sequenceDiagram
    participant user as Sales user
    participant quo as Quotation
    participant so as Sales Order
    participant dn as Delivery Note
    participant si as Sales Invoice
    participant sle as Stock Ledger
    participant gl as General Ledger
    participant pe as Payment Entry
    user->>quo: submit quotation
    quo->>so: make_sales_order
    so->>so: validate, on_submit checks credit limit and reserves stock
    so->>dn: make_delivery_note
    dn->>sle: on_submit make_sl_entries
    dn->>gl: perpetual inventory GL entries
    so->>si: make_sales_invoice
    si->>gl: make_gl_entries on submit
    si->>pe: payment against invoice
    pe->>gl: make_gl_entries, payment ledger updated
```

Key code: `SalesOrder.on_submit` (`erpnext/selling/doctype/sales_order/sales_order.py:599`) calls `check_credit_limit`, `update_reserved_qty`, `validate_approving_authority`, `update_project`, `_create_stock_reservation_entries`. `SalesInvoice.on_submit` (`erpnext/accounts/doctype/sales_invoice/sales_invoice.py:538`) updates previous-document statuses first, then the stock ledger (if `update_stock`), then `make_gl_entries`, with an explicit comment that this order avoids negative outstanding. `PaymentEntry.on_submit` writes GL and updates outstanding via the payment ledger ([Accounts](components/accounts.md)). Statuses (`per_billed`, `per_delivered`, `billing_status`) are rolled up by `StatusUpdater` ([Controllers](components/controllers.md)).

## 2. Procure to pay

Material Request -> Request for Quotation -> Supplier Quotation -> Purchase Order -> Purchase Receipt -> Purchase Invoice -> Payment Entry, each step a `make_*` mapper (see [Buying](components/buying.md)). `PurchaseReceipt` posts stock-ledger and stock-in-hand/received-but-not-billed entries through `BuyingController`/`StockController`; a Landed Cost Voucher (`make_lcv`) revalues received items afterwards. For subcontracted orders the PO spawns a Subcontracting Order and later a Subcontracting Receipt ([Subcontracting](components/subcontracting.md)).

## 3. GL posting

```mermaid
sequenceDiagram
    participant doc as Voucher (e.g. Sales Invoice)
    participant gl as general_ledger.make_gl_entries
    participant bv as BudgetValidation
    participant ple as Payment Ledger
    participant db as GL Entry table
    doc->>gl: gl_map
    gl->>bv: validate(gl_map) unless legacy controller or PCV
    gl->>gl: dimension offsets, accounting period, disabled accounts
    gl->>gl: process_gl_map merge, cost center allocation, round off
    gl->>ple: create_payment_ledger_entry
    gl->>db: save_entries
```

Cancel path: `make_reverse_gl_entries` marks the originals cancelled and inserts reversal rows. Immutable-ledger mode is checked with `is_immutable_ledger_enabled` (`erpnext/accounts/utils.py:2902`).

## 4. Stock posting and reposting

```mermaid
sequenceDiagram
    participant v as Stock voucher
    participant msl as make_sl_entries
    participant uea as update_entries_after
    participant bin as Bin
    participant riv as Repost Item Valuation
    participant sch as Scheduler
    v->>msl: list of SLE dicts
    msl->>msl: frozen-by-closing, standard-cost date, cancellation checks
    msl->>uea: repost_current_voucher(item, warehouse, posting datetime)
    uea->>uea: recompute qty, rate and value for this and later entries
    msl->>bin: update_bin_qty
    v->>riv: backdated change creates a repost request
    sch->>riv: run_parallel_reposting every 15 min, repost_entries hourly
    riv->>uea: repost SLEs, then repost_gl_entries for affected vouchers
```

Details in [Stock](components/stock.md). A Repost Item Valuation can be limited to configured time slots (`in_configured_timeslot`), resumes from a gzip JSON checkpoint, and notifies stock managers on error.

## 5. Manufacturing

```mermaid
sequenceDiagram
    participant so as Sales Order
    participant pp as Production Plan
    participant wo as Work Order
    participant mr as Material Request
    participant se as Stock Entry
    participant jc as Job Card
    so->>pp: make_production_plan
    pp->>wo: create work orders for planned items
    pp->>mr: raw material requests
    wo->>wo: on_submit updates planned qty, reserved qty, create_job_card
    wo->>se: Material Transfer for Manufacture
    jc->>jc: time logs per operation on a workstation
    wo->>se: Manufacture entry with operating cost from BOM helpers
    se->>wo: produced qty updates Work Order status
```

BOM costs are refreshed by `BOM Update Log` jobs (cost level by level, resumed every 15 minutes) - see [Manufacturing](components/manufacturing.md).

## 6. Asset depreciation

Daily scheduler -> `post_depreciation_entries` (`erpnext/assets/doctype/asset/depreciation.py:37`) -> exits unless `book_asset_depreciation_entry_automatically`; else `book_depreciation_entries(date)` -> `get_depreciable_assets_data` (assets with unposted `Depreciation Schedule` rows due) -> `_make_depreciation_entry` creates a Journal Entry per schedule and links it on the schedule row; failures roll back that asset, log, mark `depr_entry_posting_status = Failed` and notify. See [Assets](components/assets.md).

## 7. Bank reconciliation (React SPA)

```mermaid
sequenceDiagram
    participant spa as Banking SPA
    participant brt as bank_reconciliation_tool
    participant bt as Bank Transaction
    participant gl as Payment Entry / Journal Entry
    spa->>brt: get_bank_transactions
    spa->>brt: get_linked_payments for selected transaction
    brt->>brt: per-doctype matching queries scored by check_matching
    spa->>brt: reconcile_vouchers or create_payment_entry_and_reconcile
    brt->>gl: create or link voucher, set clearance date
    brt->>bt: allocate payment, update status
```

Transactions originate from Plaid sync or statement import (CSV/PDF/MT940) - see [Banking app](components/banking-app.md).

## 8. Project Costing tab

The Project form mounts the `erpnext.project_costing` island; when scrolled into view the island GETs `/api/v2/method/erpnext.projects.doctype.project.costing.project_costing.get_project_costing?project=...`. The server checks read access, instantiates `ProjectCosting` and builds sections `summary`, `monthly`, `billing`, `drivers`, `rate_gaps`, `reports`, each in its own try/except so one failing section still lets the others render ([Projects](components/projects.md), [Islands](components/islands.md)).

## 9. SLA application on any document

On every `validate` (wildcard `doc_events`), `service_level_agreement.apply(doc)` returns early during install/migrate/patch or when no SLA covers the doctype; otherwise it selects the agreement, stamps status-change metrics, computes `response_by`/`sla_resolution_by` in working time and sets `agreement_status`. Hourly `fail_overdue_agreements` flips overdue documents to Failed ([Support](components/support.md)).

## 10. Install and first run

`bench install-app erpnext` -> `after_install` -> user completes the setup wizard stages (fixtures, company, defaults, persona telemetry) -> `Company` creation installs country fixtures from `erpnext/regional` ([Setup](components/setup.md), [Regional](components/regional.md)).
