---
title: Stock (inventory, valuation, receipts and deliveries)
summary: Inventory engine - Stock Ledger valuation (FIFO, LIFO, Moving Average, Standard Cost), Bin, reposting, closing entries, reservations, Stock Entry, receipts, Landed Cost.
order: 50
sources:
  - erpnext/stock/doctype
  - erpnext/stock/stock_ledger.py
  - erpnext/stock/valuation.py
  - erpnext/stock/serial_batch_bundle.py
  - erpnext/stock/get_item_details.py
  - erpnext/stock/reorder_item.py
  - erpnext/stock/utils.py
---

# Stock (inventory, valuation, receipts and deliveries)

`erpnext/stock/` has about 280 files under `doctype/` (80 doctype folders) and a set of top-level engine modules. Reports are in [Stock reports](stock-reports.md). Stock vouchers inherit `StockController` ([Controllers](controllers.md)) and post GL through [Accounts](accounts.md) when perpetual inventory is on.

## Engine modules

| File | Responsibility |
| --- | --- |
| `erpnext/stock/stock_ledger.py` | The valuation engine. `make_sl_entries` (line 258) validates and writes Stock Ledger Entries; `update_entries_after` (line 826) recomputes running qty, valuation rate, stock value and FIFO queue forward from a posting datetime; `repost_future_sle` (line 454) drives item/warehouse reposts; `get_valuation_rate`, negative-stock and reservation checks, standard-cost guards. |
| `erpnext/stock/valuation.py` | `FIFOValuation` and `LIFOValuation` (subclasses of the abstract `BinWiseValuation`): each keeps a list of `[qty, rate]` bins with `add_stock` / `remove_stock`. Moving Average has no class here; it is computed inline in `update_entries_after.get_moving_average_values`. |
| `erpnext/stock/serial_batch_bundle.py` | `SerialBatchCreation` and helpers for building Serial and Batch Bundles; `get_serial_or_batch_nos` is also exposed to Jinja via `jinja.methods` in `hooks.py`. |
| `erpnext/stock/get_item_details.py` | Item defaults for transaction rows (price list rate, UOM conversion, taxes, warehouse, pricing rules); called by every sales/purchase/stock form. |
| `erpnext/stock/reorder_item.py` | `reorder_item` (daily) creates Material Requests for items below reorder level. |
| `erpnext/stock/stock_balance.py`, `utils.py`, `expected_valuation.py`, `valuation_adjustment.py`, `stock_ledger_audit.py`, `deprecated_serial_batch.py` | Bin recalculation helpers (`get_ordered_qty`, `get_reserved_qty`, ...), shared helpers (`get_valuation_method`, `get_combine_datetime`, `check_pending_reposting`), the Adjustment Entry logic used by Stock Reconciliation, weekly audit `audit_stock_ledger_entries`, legacy serial/batch paths. |

## Doctype families

| Family | Doctypes |
| --- | --- |
| Master data | `Item` (+ `Item Default`, `Item Price`, `Item Barcode`, `Item Supplier`, `Item Tax`, `Item Reorder`, `Item Variant`/`Item Attribute`), `Item Standard Cost`, `Warehouse`, `Warehouse Type`, `Price List`, `UOM Category`, `Manufacturer`, `Inventory Dimension`, `Company Restriction` |
| Ledger | `Stock Ledger Entry`, `Bin`, `Stock Closing Entry` / `Stock Closing Balance`, `Serial and Batch Bundle` / `Serial and Batch Entry`, `Serial No`, `Batch`, `Stock Reservation Entry` |
| Movement vouchers | `Stock Entry` (+ `Stock Entry Type`, `Stock Entry Detail`), `Stock Reconciliation`, `Purchase Receipt`, `Delivery Note`, `Landed Cost Voucher`, `Material Request`, `Pick List`, `Packing Slip`, `Putaway Rule`, `Quick Stock Balance` |
| Quality | `Quality Inspection` (+ template, parameter, reading) |
| Logistics | `Delivery Trip`, `Delivery Stop`, `Delivery Settings`, `Shipment`, `Shipment Parcel` |
| Repost | `Repost Item Valuation`, `Stock Reposting Settings` |
| Settings | `Stock Settings`, `Item Variant Settings` |

## Posting model

A stock voucher computes a list of SLE dicts and calls `make_sl_entries`. Before writing anything it:

1. refuses dates on or before a closed period that already has a completed Stock Closing Entry (`validate_stock_frozen_by_closing_entry`: "cancel the Period Closing Voucher first");
2. marks later Stock Closing Entries `Outdated` (`mark_stock_closing_outdated`), taking a row lock on the Company when a closing entry must be coordinated;
3. for Standard Cost items refuses entries dated before the item's latest standard-cost boundary (`validate_standard_cost_posting_date`);
4. on cancellation, blocks while a Repost Item Valuation for the same voucher is `In Progress`, and marks a `Queued` one `Skipped` (`validate_cancellation`), then flags the old rows `is_cancelled` and writes the reversing rows with negated qty and the original rate.

Per row it then creates the SLE, fetches or creates the `Bin`, calls `repost_current_voucher` (builds an `update_entries_after` for the item/warehouse and recomputes the current voucher's valuation fields), `update_qty_in_future_sle` (shifts `qty_after_transaction` of later entries and validates negative stock) and `update_bin_qty`. Non-stock items are ignored with a message. The inventory-dimension balance check for the voucher runs once at the end (`validate_future_dimension_balances`, deferrable).

```mermaid
flowchart TD
    voucher["Stock voucher update_stock_ledger"] --> msl["make_sl_entries"]
    msl --> guards["closing-entry freeze, standard-cost date guard, cancellation check"]
    guards --> sle["make_entry: Stock Ledger Entry submit"]
    sle --> rcv["repost_current_voucher"]
    rcv --> uea["update_entries_after.process_sle"]
    uea --> bin["update_bin_qty: Bin"]
    rcv --> fut["update_qty_in_future_sle"]
    voucher --> gl["make_gl_entries (perpetual inventory)"]
    voucher --> rfs["repost_future_sle_and_gle"]
    rfs --> riv["Repost Item Valuation (queued when later entries exist)"]
```

### Valuation methods in `update_entries_after`

`process_sle` (`erpnext/stock/stock_ledger.py:1511`) is the per-entry step. The method comes from `get_valuation_method(item_code, company)` and chooses:

- **Standard Cost**: `process_standard_cost` (line 1482) bypasses every other method. The rate is the `Item Standard Cost` effective on the posting date (`get_item_standard_rate`); stock value is qty x rate; a missing record throws.
- **Serial and Batch Bundle valuation** (`has_bundle_valuation`): rate derived from the bundle entries (`calculate_valuation_for_serial_batch_bundle`).
- **Legacy serial numbers / batchwise valuation** during reposts (`get_serialized_values`, `update_batched_values`).
- **Moving Average**: `get_moving_average_values` updates a running rate; value = qty x rate and the rate is recomputed as value / qty when qty is non-zero.
- **FIFO / LIFO**: `update_queue_values` maintains the `stock_queue` JSON stored on each SLE.
- A **Stock Reconciliation** row (not a batch row, not an adjustment entry) *asserts* qty and rate from the document instead of deriving them.

It also derives incoming rates for internal-transfer legs, produced (manufactured) rows and subcontracting returns, writes back changed rates onto the originating transaction rows (`update_outgoing_rate_on_transaction`, `update_rate_on_stock_entry`, `..._delivery_and_sales_return`, `..._purchase_receipt`), and, when an entry's `stock_value_difference` changed under perpetual inventory, adds the voucher to `repost_affected_transaction` so its GL is regenerated.

`Bin` (`erpnext/stock/doctype/bin/bin.py`) holds actual, ordered, indented, planned, reserved, production-reserved, subcontract-reserved and plan-reserved quantities per item-warehouse. `projected_qty = actual + ordered + indented + planned - reserved - reserved_for_production - reserved_for_sub_contract - reserved_for_production_plan` (`set_projected_qty`). `recalculate_values` (POST, requires write on Repost Item Valuation) rebuilds a bin from the last SLE and the source documents.

## Repost Item Valuation

`Repost Item Valuation` (`erpnext/stock/doctype/repost_item_valuation/repost_item_valuation.py`) is the queued recomputation. It has two modes (`based_on`): **Transaction** (repost from a voucher) and **Item and Warehouse**. Options: `recreate_stock_ledgers` (cancel and re-post the voucher's SLEs with negative stock allowed), `recalculate_valuation_rate` (Purchase Receipt/Invoice), `repost_only_accounting_ledgers` (regenerate GL only), `via_landed_cost_voucher`, `allow_negative_stock`, `allow_zero_rate`.

- `validate` rejects reposts that touch a closed period (`validate_period_closing_voucher`, `validate_later_vouchers_in_closed_period`) or frozen accounts. `on_submit` marks later Stock Closing Entries outdated; in tests the repost runs immediately, otherwise nothing happens until the scheduler picks it up.
- `repost(doc)` sets `In Progress`, optionally merges other queued Item-and-Warehouse reposts of the company into one walk (`merge_queued_item_reposts`, disabled when parallel reposting is on), runs `repost_sl_entries` (`repost_future_sle`), then `repost_gl_entries` for every affected voucher, and `update_consumed_material_cost_for_vouchers`. On failure it rolls back, stores the traceback, and keeps status `In Progress` for recoverable errors (timeouts, deadlocks) so the scheduler retries; otherwise `Failed` and a mail to Stock Managers (`notify_error_to_stock_managers`). `restart_reposting` resets a `Failed` entry.
- After completion `deduplicate_similar_repost` marks later queued reposts for the same item and warehouse `Skipped`.
- **Scheduling** (`erpnext/hooks.py`): `run_parallel_reposting` every 15 minutes (cron) and `repost_entries` hourly (`hourly_maintenance`). Exactly one is active: `repost_entries` returns immediately if `Stock Reposting Settings.enable_parallel_reposting` is on, and `run_parallel_reposting` returns if it is off. Parallel mode enqueues up to `no_of_parallel_reposting` (default 4) jobs on the `long` queue, never two for the same item, and each finished job re-enqueues the dispatcher. Both honour `in_configured_timeslot` (`limit_reposting_timeslot`, start/end time, a weekday exempt from the limit).
- **Resumability**: `repost_future_sle` writes progress (`reposting_data_file`, a gzip JSON built with `create_json_gz_file`) and resumes from `get_resume_point`. While reposting a raw material, dependants produced by Manufacture/Repack entries are reposted too, and separately queued reposts they cover are skipped (`skip_reposts_covered_by_dependant_repost`).
- `default_log_clearing_doctypes` in `hooks.py` clears Repost Item Valuation logs after 60 days.

## Stock Closing Entry and period locks

`Stock Closing Entry` (`erpnext/stock/doctype/stock_closing_entry/stock_closing_entry.py`) snapshots closing balances into `Stock Closing Balance` rows (`StockClosing` builds qty, value and FIFO queue per item/warehouse/batch/dimension). On submit it queues `prepare_closing_stock_balance` on the `long` queue (status `Queued` → `In Progress` → `Completed`), refuses to start while Repost Item Valuation entries up to `to_date` are pending, and chains from the previous closing (`set_from_date`). Any later stock posting or repost dated on or before its `to_date` flips it to `Outdated` (`mark_closing_entries_outdated`), and a Period Closing Voucher (see [Accounts](accounts.md)) will refuse to submit unless a fresh, `Completed` closing entry exists for its end date. Once a PCV exists, stock postings on or before the closed date are frozen. Cancelling needs the later closing entries and any covering PCV cancelled first.

## Item Standard Cost

`Item Standard Cost` (`erpnext/stock/doctype/item_standard_cost/item_standard_cost.py`) makes valuation a dated lookup instead of a derived value. Constraints enforced in code: the item must be a stock item with valuation method `Standard Cost`; effective dates must strictly increase and not be in the future; the rate must be positive; the *first* rate for an item and company is only allowed before any stock transaction exists; later rates must be effective on or after the last stock activity; negative stock blocks submission. `on_submit` revalues on-hand stock by creating and submitting a system `Stock Reconciliation` (`create_revaluation_entry`) posted after the last movement of the effective date; cancelling is refused if stock activity exists on or after the effective date. In the other direction, a `Stock Reconciliation` that changes the valuation rate of a Standard Cost item creates the `Item Standard Cost` itself (`set_standard_cost_from_reconciliation`) and cancelling the reconciliation cancels it. `get_purchase_price_variance_account` and `get_manufacturing_variance_account` resolve the variance accounts used when postings differ from standard.

## Reservations

`Stock Reservation Entry` (`erpnext/stock/doctype/stock_reservation_entry/stock_reservation_entry.py`) reserves stock (optionally specific serial/batch numbers) for Sales Orders, Work Orders (WIP and finished goods), Pick Lists, Subcontracting and inward orders. `StockReservation` creates, cancels and transfers entries between vouchers (`make_stock_reservation_entries`, `transfer_reservation_entries_to`, `cancel_stock_reservation_entries`). It also maintains `Bin.reserved_stock`. In the ledger engine, `update_entries_after.get_reserved_stock` computes reserved minus delivered/transferred/consumed, and `validate_reserved_stock` blocks ledger entries that would breach reservations; `Stock Reconciliation` and `Stock Entry` also check reservation before cancelling or moving reserved stock.

## Serial and Batch Bundle

`SerialandBatchBundle` (`erpnext/stock/doctype/serial_and_batch_bundle/serial_and_batch_bundle.py`) is the document through which an SLE refers to serial numbers and batches (the `Serial and Batch Entry` child rows). It validates serial status and duplicates, batch availability and future-negative batch quantity, computes incoming rates for inward bundles (`set_incoming_rate_for_inward_transaction`) and outgoing rates from the ledger for outward ones (`set_incoming_rate_for_outward_transaction`), handles returns by looking up original bundles (`set_valuation_rate_for_return_entry`), and offers CSV upload (`upload_csv_file`). `make_bundle_using_old_serial_batch_fields` on vouchers converts legacy serial/batch text fields into bundles on submit.

## Stock Entry

`StockEntry(StockController, SubcontractingInwardController)` (`erpnext/stock/doctype/stock_entry/stock_entry.py:175`, ~7,000 lines) covers Material Receipt/Issue/Transfer, Material Transfer for Manufacture, Material Consumption for Manufacture, Manufacture, Repack, Disassemble, Send to Subcontractor, Subcontracting Delivery/Return and Receive from Customer. It overrides `validate` without calling `super()` (a long ordered list of purpose, Work Order, Job Card, BOM, Purchase Order and batch checks, then `calculate_rate_and_amount`), so shared checks such as inventory dimensions are called explicitly. `on_submit` (line 802) updates the Work Order, reservations and subcontracting order, runs `update_stock_ledger`, `make_gl_entries`, `repost_future_sle_and_gle`, project consumed cost and Pick List status; Material Transfer with `add_to_transit` sets the Material Request transfer status "In Transit". Disassembly rows are derived from the source manufacture entry and verified (`validate_disassembly_quantities`). A `doc_events` hook on `Stock Entry` updates Material Request completed/requested qty on submit and cancel.

## Purchase Receipt, Delivery Note, Landed Cost

- `PurchaseReceipt(BuyingController)` `on_submit` (line 395): approving authority, PO status update, billing status, bundles, then `update_stock_ledger`, `make_gl_entries`, `repost_future_sle_and_gle`, subcontracting consumed qty and reservation. The comments state the ordering rule: the stock ledger comes after the previous-document status update because Bin ordered qty depends on PO ordered qty. Mappers: `make_purchase_invoice`, `make_purchase_return`, `make_stock_entry`, `make_inter_company_delivery_note`, `make_lcv`.
- `DeliveryNote(SellingController)` `on_submit` (line 501) follows the same ordering (Sales Order delivered qty before the ledger because Bin reserved qty depends on it), checks packed qty and credit limit (not for returns), can create a credit-note return invoice, and reserves/consumes stock reservations. Mappers: `make_sales_invoice`, `make_delivery_trip`, `make_installation_note`, `make_packing_slip`, `make_shipment`, `make_sales_return`, `make_inter_company_purchase_receipt`.
- `LandedCostVoucher` (`erpnext/stock/doctype/landed_cost_voucher/landed_cost_voucher.py`) distributes `total_taxes_and_charges` over receipt items by Qty, Amount or manually (`distribute_charges`, rounding absorbed by `absorb_rounding_difference`), can claim amounts from vendor invoices, and on submit/cancel calls `update_landed_cost`, which updates each receipt's item valuation rates and then *cancels and re-posts* the receipt's stock ledger and GL with `via_landed_cost_voucher=True` (negative stock tolerated), followed by `repost_future_sle_and_gle`.
- `Stock Reconciliation` has an `Adjustment Entry` purpose (`ADJUSTMENT_ENTRY`) that resets item-warehouse balances through `AdjustmentEntry` (`erpnext/stock/valuation_adjustment.py`) rather than counting; normal reconciliations build "current" bundles for existing serial/batch stock (`make_bundle_for_current_qty`) and drop unchanged rows (`remove_items_with_no_change`).
- `Pick List` picks locations by warehouse priority (`get_available_item_locations`, `set_item_locations`), tracks picked/delivered qty on Sales Order items and bundles, and can create stock reservations.
- `Material Request` maps to Purchase Order, RFQ, Supplier Quotation, Stock Entry and in-transit Stock Entry.

## Company restrictions and permissions

`Company Restriction` (`erpnext/stock/doctype/company_restriction/`) supplies `get_permission_query_conditions`, `has_permission`, `get_inherited_permission_query_conditions`, `validate_allowed_companies` and `validate_transaction_company`. In `hooks.py` these are registered for `Item`, `Customer`, `Supplier` and as wildcard (`"*"`) permission and validate hooks - every document write passes through `validate_transaction_company`.

## Item search

`erpnext/stock/doctype/item/item_search.py` (`ItemSearch`) is registered in `sqlite_search` in `hooks.py`; `reindex_item` / `reindex_renamed_item` run on Item `on_update` / `after_rename`.

## Scheduled jobs

`erpnext.stock.reorder_item.reorder_item` and `erpnext.stock.doctype.serial_no.serial_no.update_maintenance_status` (both `daily_maintenance`), `erpnext.stock.stock_ledger_audit.audit_stock_ledger_entries` (weekly), and the repost jobs above.

See also [Controllers](controllers.md), [Manufacturing](manufacturing.md), [Subcontracting](subcontracting.md).
