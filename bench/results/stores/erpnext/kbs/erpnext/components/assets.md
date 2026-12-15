---
title: Assets (fixed assets and depreciation)
summary: Fixed-asset module - Asset, Asset Category, depreciation schedules and methods, capitalization, CWIP, movement, repair, value adjustment, shift allocation, maintenance - and its daily jobs.
order: 140
sources:
  - erpnext/assets
---

# Assets (fixed assets and depreciation)

`erpnext/assets/` (about 100 files) manages the fixed-asset lifecycle from purchase to disposal. Accounting entries are written through [Accounts](accounts.md); `Asset` and `Asset Repair` extend `AccountsController`, `Asset Capitalization` extends `StockController` (see [Controllers](controllers.md)).

## Doctypes

| Group | Doctypes |
| --- | --- |
| Core | `Asset` (`erpnext/assets/doctype/asset/asset.py:45`), `Asset Category` (+ `Asset Category Account`), `Asset Finance Book`, `Location`, `Linked Location` |
| Depreciation | `Asset Depreciation Schedule` (one per asset and finance book), `Depreciation Schedule` (child rows with `schedule_date`, `depreciation_amount`, `journal_entry`), `Asset Shift Factor`, `Asset Shift Allocation` |
| Lifecycle events | `Asset Capitalization` (+ asset/service/stock item rows), `Asset Movement` (+ item), `Asset Repair` (+ consumed item, purchase invoice), `Asset Value Adjustment`, `Asset Activity` |
| Maintenance | `Asset Maintenance`, `Asset Maintenance Task`, `Asset Maintenance Team`, `Maintenance Team Member`, `Asset Maintenance Log` |

Reports: `fixed_asset_register` (with CWIP, finance-book and value-adjustment logic in `fixed_asset_register.py`), `asset_activity`, `asset_maintenance`. Related reports `asset_depreciation_ledger` and `asset_depreciations_and_balances` sit under `erpnext/accounts/report` ([Accounts reports](accounts-reports.md)).

## Asset lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted: submit (GL entry unless CWIP)
    Submitted --> PartiallyDepreciated: depreciation JE posted
    PartiallyDepreciated --> FullyDepreciated: last row posted
    Submitted --> Sold: Sales Invoice
    Submitted --> Scrapped: scrap Journal Entry
    Submitted --> InMaintenance: due maintenance log
    Submitted --> Capitalized: consumed by Asset Capitalization
    Draft --> Cancelled
    Submitted --> Cancelled: cancel reverses GL and schedules
```

The diagram is indicative: transitions are inferred from the status options and the submit/cancel code, and `Asset.get_status` is authoritative (not traced line by line). Statuses come from the `status` Select on `Asset` (Draft, Submitted, Cancelled, Partially Depreciated, Fully Depreciated, Sold, Scrapped, In Maintenance, Out of Order, Issue, Receipt, Capitalized, Work In Progress); `get_status`/`set_status` compute it.

- `validate` (`asset.py:127`) validates category, precision, linked purchase documents (an asset is linked to a Purchase Receipt or Purchase Invoice item matched by qty or amount in `get_linked_item`), item (must be a non-stock fixed-asset item), cost center, opening accumulated depreciation and finance books.
- `on_update` calls `create_asset_depreciation_schedule`: for each finance-book row it creates or regenerates a **draft** `Asset Depreciation Schedule`, only regenerating when asset details or manual-method settings changed (`evaluate_and_recreate_depreciation_schedule`).
- `on_submit` validates the in-use date, creates an Asset Movement for initial location (`make_asset_movement`), books the fixed-asset GL entry (`make_gl_entries`) unless the asset is a CWIP component or already booked, converts draft schedules to active (`convert_draft_asset_depr_schedules_into_active`), and logs an `Asset Activity`.
- `on_cancel` cancels movements, deletes depreciation entries and schedules, cancels capitalizations, and reverses GL (`make_reverse_gl_entries`).
- Asset types: `Existing Asset`, `Composite Asset`, `Composite Component`; a composite asset must be capitalized (`has_active_capitalization`) before submit. `split_asset` splits a submitted asset by quantity and adjusts depreciation journal entries (`add_reference_in_jv_on_split` etc.).

## Depreciation

`DepreciationScheduleController(StraightLineMethod, WDVMethod)` (`erpnext/assets/doctype/asset_depreciation_schedule/deppreciation_schedule_controller.py:25`) generates schedule rows; the schedule doctype subclasses it. Methods (`depreciation_methods.py`): Straight Line (fixed, daily pro-rata, or shift-based via `Asset Shift Factor`), Written Down Value and Double Declining Balance (yearly amount recomputed when the fiscal year changes; `get_wdv_or_dd_depr_amount` is wrapped with `@erpnext.allow_regional` so countries can override it), and Manual (rows entered by the user and validated so the total equals the depreciable value). `Accounts Settings.calculate_depr_using_total_days` switches daily pro-rata maths. `reschedule_depreciation` regenerates rows after value adjustments, repairs or shift changes; `Asset Shift Allocation` replaces the active schedule (`replace_active_depr_schedule`).

### Posting depreciation

`erpnext.assets.doctype.asset.depreciation.post_depreciation_entries` runs daily. It returns immediately unless `Accounts Settings.book_asset_depreciation_entry_automatically` is set, then `book_depreciation_entries` selects assets (submitted, `calculate_depreciation`, status Submitted/Partially Depreciated/In Maintenance) with unposted schedule rows due on or before the date, skipping companies whose frozen-accounts limit would be violated, and calls `_make_depreciation_entry` per schedule inside try/except with rollback; failures set `depr_entry_posting_status` to Failed and notify users (`notify_depr_entry_posting_error`). `make_depreciation_entry` is the whitelisted manual path and checks write permission on the schedule, asset and Journal Entry. Accounts and cost centre come from the Asset Category (`get_depreciation_accounts`) and Company (`depreciation_cost_center`, `series_for_depreciation_entry`).

## Other jobs and rules

| Job (hooks.py) | Purpose |
| --- | --- |
| `asset.update_maintenance_status` (daily) | Re-evaluates status for assets that need maintenance (`has_due_maintenance`). |
| `asset.make_post_gl_entry` (daily) | For categories with CWIP enabled, books the fixed-asset entry once `available_for_use_date` is reached (`post_cwip_gl_entry`, with savepoint rollback per asset). |
| `asset_maintenance_log.update_asset_maintenance_log_status` (daily) | Marks overdue logs. |

`Asset Activity` and `Asset Maintenance Log`, `Asset Shift Allocation` use company-linked permissions (`permission_query_conditions` and `has_permission` in `hooks.py`); `asset_activity` is in `ignore_links_on_delete`. Asset disposal runs through `Sales Invoice` (`make_sales_invoice` in `asset.py`) and scrapping through a Journal Entry (`journal_entry_for_scrap`). Period-closing validation applies to `Asset`, `Asset Capitalization` and `Asset Repair` (`period_closing_doctypes`).
