---
title: Stock reports
summary: Stock reports - Stock Balance (closing-balance openings, DuckDB snapshot), ledger, FIFO ageing, batch/serial, planning, and integrity diagnostics that can queue reposts.
order: 60
sources:
  - erpnext/stock/report
---

# Stock reports

`erpnext/stock/report/` has about 50 report folders (roughly 190 source files with filters, tests and JSON definitions). Most follow the script-report layout of [Accounts reports](accounts-reports.md): `execute(filters)` in `<name>.py`, filter UI in `<name>.js`, definition in `<name>.json`. A few have no Python module at all because they are **Report Builder** reports defined only by their JSON (for example `erpnext/stock/report/serial_no_status/serial_no_status.json` has `"report_type": "Report Builder"` on `Serial No`; `serial_no_warranty_expiry`, `serial_no_service_contract_expiry`, `item_wise_price_list_rate` have no `.py` either). The ledger they read is described in [Stock](stock.md).

## Families

| Family | Reports |
| --- | --- |
| Balances and valuation | `stock_balance`, `stock_ageing`, `stock_projected_qty`, `total_stock_summary`, `warehouse_wise_stock_balance`, `warehouse_wise_item_balance_age_and_value`, `item_balance_(simple)`, `stock_analytics`, `stock_valuation_comparison`, `cogs_by_item_group` |
| Ledgers | `stock_ledger`, `serial_no_ledger`, `stock_ledger_entries_of_cancelled_vouchers`, `serial_and_batch_summary` |
| Batch and serial | `available_batch_report`, `available_serial_no`, `batch_wise_balance_history`, `batch_item_expiry_status`, `negative_batch_report`, `serial_no_status`, `serial_no_and_batch_traceability`, `serial_no_warranty_expiry`, `serial_no_service_contract_expiry` |
| Planning | `item_shortage_report`, `items_to_be_requested`, `itemwise_recommended_reorder_level`, `reserved_stock`, `requested_items_to_be_transferred`, `delayed_item_report`, `delayed_order_report`, `material_requests_for_which_supplier_quotations_are_not_created` |
| Pricing and catalogue | `item_prices`, `item_price_stock`, `item_wise_price_list_rate`, `item_variant_details`, `item_where_used`, `bom_search`, `product_bundle_balance`, `item_wise_consumption`, `landed_cost_report`, `purchase_receipt_trends`, `delivery_note_trends` |
| Integrity checks | `stock_ledger_invariant_check`, `stock_ledger_variance`, `stock_and_account_value_comparison`, `incorrect_stock_value_report`, `incorrect_balance_qty_after_transaction`, `incorrect_serial_no_valuation`, `incorrect_serial_and_batch_bundle`, `fifo_queue_vs_qty_after_transaction_comparison`, `stock_qty_vs_batch_qty`, `stock_qty_vs_serial_no_count` |

## Stock Balance

`erpnext/stock/report/stock_balance/stock_balance.py` has three entry points:

- `execute` -> `StockBalanceReport(filters).run()` (line 63). `run` prepares opening stock, builds an SLE query ordered by `posting_datetime, creation`, folds entries into an `item_warehouse_map` (`opening_qty`, `in_qty`, `out_qty`, `bal_qty`, values and `val_rate`), then drops item-warehouses with no activity.
- **Opening balance from closing entries**: `prepare_opening_stock` loads `Stock Closing Balance` rows of the last `Stock Closing Entry` before `from_date` (`StockClosing(company, from_date, from_date).last_closing_balance`) and starts the SLE scan the day after (`start_from`). Opening stays purely SLE-derived when the `ignore_closing_balance` or `show_dimension_wise_stock` filter is set, because closing balances only keep item-warehouse and per-dimension totals. Batch-wise closing rows are skipped to avoid overwriting the item-level opening. See [Stock](stock.md) for how closing entries are produced.
- `AdjustmentNetting` (`erpnext/stock/valuation_adjustment.py`) is applied to the entry stream so Adjustment Entry reconciliations, which move stock out and back in, are netted instead of inflating in/out quantities. With `show_stock_ageing_data` the report also calls `FIFOSlots` from `stock_ageing`.
- Dimension-wise mode revalues rows in a shared pool at the latest valuation rate (`set_pool_rate_on_dimension_rows`) and parks residual value on the row without dimensions (`add_stranded_pool_values`).
- `execute_snapshot_report` delegates to `stock_balance_snapshot.execute`, which runs SQL against a DuckDB replica of `tabStock Ledger Entry` (`LEDGER_SQL`, `SEGMENTS_SQL`, `REPLAY_SQL`, pyarrow tables, `get_latest_complete_sync`). Rows that cannot be aggregated arithmetically (Stock Reconciliations and tiny negative quantities, flagged `replay`) are replayed through the Python `StockBalanceReport` logic; the rest are summed in SQL by segment. The replica itself is a Frappe-framework feature and is not provisioned in this repository. The same snapshot pattern exists for four GL-based reports (see [Accounts reports](accounts-reports.md)).

## Stock Ledger and Stock Ageing

- `erpnext/stock/report/stock_ledger/stock_ledger.py` `execute` (line 26) validates the date range, warns when reposting is in progress (`is_reposting_item_valuation_in_progress`), loads SLEs, an opening row (`get_opening_balance`, `get_opening_balance_from_batch` when filtering by batch, per-dimension openings otherwise) and item details; with `segregate_serial_batch_bundle` or a batch filter it expands Serial and Batch Bundles into per-batch rows (`get_serial_batch_bundle_details`, `get_segregated_bundle_entries`) and recomputes balances per batch. `apply_permitted_warehouses` honours warehouse permissions.
- `erpnext/stock/report/stock_ageing/stock_ageing.py` defines `FIFOSlots` (line 287), a replay engine that rebuilds FIFO "slots" (qty, rate, date; batch and serial variants) from Stock Ledger Entries rather than trusting the stored `stock_queue`. It handles returns at the return rate, incoming transfer legs, negative batch stock, Stock Reconciliation revaluation and LIFO items (consumes from the end); Moving Average items get slot values recomputed at the current valuation rate (`_recompute_moving_average_slots`); batch pools are re-spread proportionally (`_rebalance_batch_slots`). `FIFOSlots` and `get_average_age` are reused by `stock_balance` and other ageing-based reports. SLE streaming uses an unbuffered cursor, so valuation lookups are prefetched before the loop.
- `stock_analytics.get_period` / `get_period_date_ranges` (weekly, monthly, quarterly, half-yearly, yearly buckets, with yearly snapping to the fiscal year start) are reused by manufacturing reports (see [Manufacturing reports](manufacturing-reports.md)).

## Integrity reports and the repost loop

These reports are the diagnostic side of `Repost Item Valuation` ([Stock](stock.md)); two of them can create repost documents.

| Report | What it checks |
| --- | --- |
| `stock_ledger_invariant_check` | For one item and warehouse, replays `SLE` rows in `posting_datetime, creation` order and compares stored `qty_after_transaction` with a running sum of `actual_qty` (Stock Reconciliation rows reset the running qty to the document row), stored `stock_value` with the running sum of `stock_value_difference`, and the stored `valuation_rate` with `stock_value / qty`. For FIFO items (not Moving Average, not serial/bundle/batchwise) it also checks the `stock_queue` JSON: queue qty/value versus the SLE, and queue value change versus `stock_value_difference`. `show_incorrect_entries` returns the rows from one before the first mismatch. |
| `stock_ledger_variance` | Runs the invariant check for every item-warehouse combination that has a Bin (stock items, leaf warehouses of a company; disabled ones only with `include_disabled`) and reports the first row with a difference in Qty, Value or Valuation as chosen by `difference_in`. |
| `stock_and_account_value_comparison` | Requires perpetual inventory for the company. Per voucher, sums `stock_value_difference` from SLE and the net debit of stock accounts from GL and lists vouchers whose difference exceeds 0.1, plus GL-only vouchers with no SLE. Its whitelisted POST actions `create_reposting_entries` (submits `Repost Item Valuation` documents: by transaction for Purchase Receipt/Invoice with `recalculate_valuation_rate`, otherwise by item-warehouse from the earliest affected SLE, both with negative stock allowed) and `create_gl_reposting_entries` (GL-only reposts via `repost_only_accounting_ledgers`; restricted to the **Accounts Manager** role; refuses vouchers in a period closed by a Period Closing Voucher or a closed Accounting Period; skips vouchers that already have a GL-only repost pending) turn findings into repairs. |
| `incorrect_stock_value_report`, `incorrect_balance_qty_after_transaction`, `incorrect_serial_no_valuation`, `incorrect_serial_and_batch_bundle`, `fifo_queue_vs_qty_after_transaction_comparison`, `stock_qty_vs_batch_qty`, `stock_qty_vs_serial_no_count` | Targeted variants of the same idea (their code was not read for this page). |

Stock-versus-GL comparison reports live here, while GL-side billing-gap reports live under `erpnext/accounts/report`. The weekly `audit_stock_ledger_entries` job (`erpnext/stock/stock_ledger_audit.py`) is separate from these reports.
