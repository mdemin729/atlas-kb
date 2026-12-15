---
title: Accounts reports
summary: Accounting script reports - financial statements and template engine, closing-balance openings, DuckDB snapshots, Payment Ledger based receivable/payable ageing, registers, banking.
order: 30
sources:
  - erpnext/accounts/report
---

# Accounts reports

`erpnext/accounts/report/` contains about 58 report folders plus shared modules (`financial_statements.py`, `utils.py`, `non_billed_report.py`, `order_billing_as_on.py`). Each folder follows the Frappe *script report* convention: `<name>.json` (report definition and roles), `<name>.py` exposing `execute(filters)`, `<name>.js` (filter UI) and `test_<name>.py`. Some add an HTML template (`accounts_receivable.html`, `balance_sheet.html`, `cash_flow.html`). The ledgers they read are described in [Accounts](accounts.md).

## Shared modules

| File | Role |
| --- | --- |
| `erpnext/accounts/report/financial_statements.py` | Period lists (`get_period_list`, `build_period_list`, dimension-grouped periods), account-tree helpers (`get_accounts`, `filter_accounts`, `accumulate_values_into_parents`), `get_data` (line 353), `set_gl_entries_by_account` (line 623), `get_accounting_entries` (line 695), `get_columns` (line 857) and the Growth/Margin view transforms. Used by Balance Sheet, Profit and Loss, Cash Flow and the consolidated statements. |
| `erpnext/accounts/report/utils.py` | Date-range validation (`validate_date_range`, imported by selling and manufacturing reports), currency conversion (`convert_to_presentation_currency`, `get_currency`), `has_gl_entry_restrictions`. |
| `erpnext/accounts/report/non_billed_report.py`, `order_billing_as_on.py` | Backing logic for "to be billed/received" style reports. |
| `erpnext/accounts/doctype/financial_report_template/financial_report_engine.py` | `FinancialReportEngine`: a template-driven statement generator used by Balance Sheet, Cash Flow, Profit and Loss and `custom_financial_statement` when `filters.report_template` is set. |

## Report families

| Family | Reports |
| --- | --- |
| Financial statements | `balance_sheet`, `profit_and_loss_statement`, `cash_flow`, `trial_balance`, `trial_balance_simple`, `trial_balance_for_party`, `consolidated_trial_balance`, `consolidated_financial_statement`, `custom_financial_statement`, `financial_ratios`, `gross_and_net_profit_report`, `dimension_wise_accounts_balance_report`, `profitability_analysis`, `budget_variance_report` |
| Ledgers | `general_ledger`, `payment_ledger`, `day_book`, `voucher_wise_balance`, `account_balance`, `general_and_payment_ledger_comparison`, `invalid_ledger_entries` |
| Receivable and payable | `accounts_receivable`, `accounts_receivable_summary`, `accounts_payable`, `accounts_payable_summary`, `consolidated_accounts_*`, `customer_ledger_summary`, `supplier_ledger_summary`, `payment_period_based_on_invoice_date` |
| Registers and trends | `sales_register`, `purchase_register`, `item_wise_sales_register`, `item_wise_purchase_register`, `pos_register`, `sales_invoice_trends`, `purchase_invoice_trends`, `sales_payment_summary`, `sales_partners_commission`, `gross_profit` |
| Billing gaps | `delivered_items_to_be_billed`, `received_items_to_be_billed`, `billed_items_to_be_received`, `inactive_sales_items`, `calculated_discount_mismatch` |
| Banking | `bank_reconciliation_statement`, `bank_clearance_summary`, `cheques_and_deposits_incorrectly_cleared` |
| Tax and shares | `tax_withholding_details`, `tds_computation_summary`, `share_balance`, `share_ledger` |
| Assets and deferrals | `asset_depreciation_ledger`, `asset_depreciations_and_balances`, `deferred_revenue_and_expense` |

## How financial statements read the ledger

`get_data` loads the account tree for one root type, fetches GL rows for each root via `set_gl_entries_by_account`, adds each row's `debit - credit` to the period buckets it falls in (`calculate_values`), rolls children into parents, flips sign for Credit-natured roots (`prepare_data`), hides zero rows and appends a total.

```mermaid
flowchart TD
    exec["balance_sheet.execute"] --> tpl{"report_template set?"}
    tpl -->|"yes"| eng["FinancialReportEngine.execute"]
    tpl -->|"no"| pl["build_period_list"]
    pl --> gd["get_data per root type: Asset, Liability, Equity"]
    gd --> sg["set_gl_entries_by_account"]
    sg --> acb{"closing balances enabled and a PCV exists before period start?"}
    acb -->|"yes"| acbq["read Account Closing Balance for that PCV, then GL Entry after it"]
    acb -->|"no"| glq["read GL Entry from the beginning"]
    acbq --> calc["calculate_values, accumulate_values_into_parents, prepare_data"]
    glq --> calc
    calc --> out["rows + provisional profit/loss + chart + summary"]
```

Non-obvious points:

- **Opening balances come from `Account Closing Balance`** when no `from_date` is given (balance sheet style) and `Accounts Settings.ignore_account_closing_balance` is off and the user has no GL restrictions (`has_gl_entry_restrictions`): the latest submitted Period Closing Voucher before `period_start_date` supplies the opening rows and GL Entry is read only from the day after. `ignore_is_opening_check_for_reporting` controls whether `is_opening = Yes` rows are excluded.
- GL queries always use `is_cancelled = 0`, force the `posting_date_company_index`, honour finance book (default-book entries only when `include_default_book_entries`), project, cost center (with children) and every accounting dimension, and append the user's match conditions.
- `ignore_closing_entries` drops `Period Closing Voucher` rows (GL) or `is_period_closing_voucher_entry` rows (closing balances); Cash Flow uses it for its net profit figure so closing entries do not zero it.
- **Balance Sheet** (`balance_sheet.py:33`) adds a provisional profit/loss row (assets minus liabilities minus equity per period) and, when accumulated and an opening balance exists, an "unclosed" profit/loss row (`get_unclosed_profit_loss`); `check_opening_balance` warns when opening balances do not balance.
- **Cash Flow** (`cash_flow.py:36`) starts with net profit from Income and Expense, then builds three fixed sections (Operations, Investing, Financing) from a hard-coded list of Account `account_type` values in `get_cash_flow_accounts` (Depreciation, Receivable, Payable, Stock and other balance-sheet accounts; Fixed Asset; Equity) evaluated by `get_account_type_based_data`, and finishes with Net Change in Cash and, optionally, opening/closing cash (not supported when grouped by dimension).
- **Template engine**: `FinancialReportEngine` (`financial_report_engine.py:211`) runs `collect_financial_data` -> `process_calculations` -> `format_report_data` -> `apply_view_transformation`, with `FinancialQueryBuilder` fetching balances (opening from closing balances or GL, plus gap movements and running balances) and `FilterExpressionParser` / formula classes evaluating row formulas from the `Financial Report Template` rows. `custom_financial_statement.execute` is only a wrapper around it.

### DuckDB snapshot paths

Five reports expose a second entry point `execute_snapshot_report(filters)`: `general_ledger`, `trial_balance`, `balance_sheet`, `profit_and_loss_statement` (in `erpnext/accounts/report/...`) and `stock_balance` (see [Stock reports](stock-reports.md)). Each obtains a connection with `frappe.database.duckdb.database.get_latest_sync("GL Entry")` and, if the table has not been synced, throws "<Report> requires GL Entry to be synced to DuckDB". Only `GL Entry` is read from DuckDB (`_fetch_gl_rows_duckdb`, `get_data_duckdb`); account metadata still comes from the main database. Trial Balance falls back to the normal `execute` when the user has GL restrictions (`erpnext/accounts/report/trial_balance/trial_balance.py:620`). How the replica is provisioned is a Frappe framework feature and is not defined in this repository.

## Receivable and payable reports

`ReceivablePayableReport` (`erpnext/accounts/report/accounts_receivable/accounts_receivable.py:51`) serves both directions: `accounts_receivable.execute` and `accounts_payable.execute` pass `account_type` Receivable or Payable. It is reused by `accounts_receivable_summary` (`AccountsReceivableSummary` subclass), `consolidated_accounts_receivable` (`ConsolidatedReceivablePayable`, runs per company) and `payment_period_based_on_invoice_date`.

How it computes:

1. `prepare_ple_query` selects non-`delinked` **Payment Ledger Entry** rows up to `report_date` (the header comment in the file states the report is based on Payment Ledger Entries), with party, account, cost center, project, sales person/partner, payment term template, accounting dimension and user-permission filters.
2. `fetch_ple_in_buffered_cursor` (or the unbuffered variant, selected by `Accounts Settings.receivable_payable_fetch_method`) first initialises one balance per voucher (`init_voucher_balance`) and then, in a second pass, allocates every entry to it (`update_voucher_balance`): positive amounts of a voucher on itself are `invoiced`, Payment/Journal Entry rows against another voucher reduce `paid`, returns fold into `credit_note` of the invoice they settle (`return_entries`), and negative entries are payments or credit notes.
3. `build_data` adds invoice details (bill number, due date), delivery notes, party details and optionally splits by payment term (`allocate_outstanding_based_on_payment_terms`), future payments (`get_future_payments`) and exchange-rate revaluation journals.
4. `set_ageing` buckets `outstanding` by days between `age_as_on` and the posting date, due date or supplier invoice date (`ageing_based_on`) using the comma-separated `range` filter (default `30, 60, 90, 120`). Entries dated after the age date go to `range0`.

Standard print layouts for these reports live in [`erpnext/accounts/print_format/`](accounts.md).

## Other notable implementations

- `general_ledger.py` (`execute` at `erpnext/accounts/report/general_ledger/general_ledger.py:34`) validates filters (company, dates, account/voucher combinations vs `categorize_by`), derives the display currency from the account or party (switching to presentation currency when a foreign-currency account is chosen), loads GL rows with grouping-dependent ordering, and builds opening/closing rows in `get_data_with_opening_closing`. `general_ledger_remarks_length` in Accounts Settings truncates remarks.
- `gross_profit.py` uses `GrossProfitGenerator` (line 518). The buying amount per invoice row (`get_buying_amount`) is, in order: drop-ship purchase cost, last purchase rate for non-stock items, the Stock Ledger value difference of the invoice or delivery note row when stock was updated, the delivery note's incoming value, the Sales Order/Delivery Note link, else the average buying rate. It also handles product bundles, returns and legacy returns.
- `consolidated_financial_statement.py` includes a `CurrencyTranslator` for converting subsidiary currencies.
- `invalid_ledger_entries`, `voucher_wise_balance` and `general_and_payment_ledger_comparison` are the diagnostics behind `run_ledger_health_checks` in [Accounts](accounts.md).

## Conventions worth knowing

- Reports that must be usable from other apps are exposed through hooks (`get_amounts_not_reflected_in_system_for_bank_reconciliation_statement`, `get_entries_for_bank_clearance_summary`, `get_entries_for_bank_reconciliation_statement` in `erpnext/hooks.py`).
- Print layouts for statements live outside the report folders, in `erpnext/accounts/print_format/` (for example `accounts_receivable_standard`, `balance_sheet_standard`, `general_ledger_standard`).
- Tests per report live next to the report (`test_<name>.py`); `erpnext/manufacturing/report/test_reports.py` is a generic smoke test for the manufacturing reports.
