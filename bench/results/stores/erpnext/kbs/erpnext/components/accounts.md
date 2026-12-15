---
title: Accounts (doctypes, ledgers, payments)
summary: Accounting doctypes and engine - GL posting and reversal, payment ledger, Payment Entry, reconciliation, Sales Invoice submit, period closing, repost, budgets, pricing, subscriptions.
order: 20
sources:
  - erpnext/accounts/doctype
  - erpnext/accounts/general_ledger.py
  - erpnext/accounts/utils.py
  - erpnext/accounts/party.py
  - erpnext/accounts/deferred_revenue.py
  - erpnext/accounts/print_format
  - erpnext/accounts/custom
---

# Accounts (doctypes, ledgers, payments)

`erpnext/accounts/` is the largest module (about 640 source files under `doctype/` alone, ~190 doctype folders). Reports are covered in [Accounts reports](accounts-reports.md); the bank-reconciliation UI is in [Banking app](banking-app.md). Vouchers inherit from [Controllers](controllers.md).

## Layout

| Path | Contents |
| --- | --- |
| `erpnext/accounts/doctype/<name>/` | One folder per doctype: `<name>.json` (schema), `<name>.py` (controller), `<name>.js` (form script), `test_<name>.py`. |
| `erpnext/accounts/general_ledger.py` | The only sanctioned path to write GL Entries (`make_gl_entries`, `make_reverse_gl_entries`). |
| `erpnext/accounts/utils.py` | Fiscal years, balances, payment ledger entries, reconciliation helpers, exchange-rate revaluation jobs, ledger health checks. |
| `erpnext/accounts/party.py` | Party defaults/account resolution (`get_party_account`, `get_party_details`). |
| `erpnext/accounts/deferred_revenue.py` | Deferred revenue/expense booking (`process_deferred_accounting`, run monthly). |
| `erpnext/accounts/custom/address.py` | `ERPNextAddress`, attached to Frappe's Address through `extend_doctype_class` in `erpnext/hooks.py`. |
| `erpnext/accounts/print_format/` | 39 standard print formats, JSON only (see below). |
| `erpnext/accounts/dashboard_chart*`, `accounts_dashboard` | Dashboard chart definitions and a custom chart source (`account_balance_timeline`). |

## Doctype families

| Family | Key doctypes |
| --- | --- |
| Chart and structure | `Account` (with `chart_of_accounts/verified` and `unverified` JSON templates per country), `Cost Center`, `Fiscal Year`, `Finance Book`, `Accounting Dimension`, `Accounting Dimension Filter`, `Accounting Period`, `Account Category` |
| Ledgers | `GL Entry`, `Payment Ledger Entry`, `Advance Payment Ledger Entry`, `Account Closing Balance`, `Repost Accounting Ledger`, `Repost Payment Ledger`, `Ledger Merge`, `Ledger Health Monitor` |
| Invoicing | `Sales Invoice`, `Purchase Invoice`, `POS Invoice` (+ item, advance, taxes child tables), `Opening Invoice Creation Tool`, `Dunning`, `Invoice Discounting`, `Subscription` / `Subscription Plan` / `Process Subscription` |
| Payments | `Payment Entry`, `Payment Request`, `Payment Order`, `Payment Reconciliation`, `Process Payment Reconciliation`, `Payment Terms Template`, `Payment Gateway Account`, `Mode of Payment`, `Unreconcile` records |
| Journal | `Journal Entry`, `Journal Entry Template`, `Exchange Rate Revaluation`, `Period Closing Voucher`, `Process Period Closing Voucher`, `Process Deferred Accounting` |
| Tax | `Sales/Purchase Taxes and Charges Template`, `Tax Rule`, `Tax Category`, `Item Tax Template`, `Tax Withholding Category/Entry/Group/Rate`, `Shipping Rule` |
| Pricing and promotion | `Pricing Rule`, `Promotional Scheme`, `Coupon Code`, `Loyalty Program` / `Loyalty Point Entry` |
| Budgeting | `Budget`, `Budget Distribution`, `Monthly Distribution`, `Cost Center Allocation` |
| Banking | `Bank`, `Bank Account`, `Bank Transaction`, `Bank Reconciliation Tool`, `Bank Clearance`, `Bank Statement Import` / `Bank Statement Import Log`, `Bank Transaction Rule`, `Bank Guarantee` |
| POS | `POS Profile`, `POS Opening Entry`, `POS Closing Entry`, `POS Invoice Merge Log`, `POS Settings`, `Cashier Closing` |
| Other | `Share Type/Transfer/Balance`, `Shareholder`, `Financial Report Template` / `Financial Report Row`, `Currency Exchange Settings`, `Bisect Accounting Statements`, `Process Statement of Accounts`, `Chart of Accounts Importer`, `Accounts Settings` |

## The posting pipeline

Every voucher builds a `gl_map` (list of dicts) and hands it to `make_gl_entries` (`erpnext/accounts/general_ledger.py:30`).

```mermaid
flowchart TD
    voucher["Voucher.make_gl_entries"] --> mge["make_gl_entries"]
    mge -->|"cancel=False"| bud["BudgetValidation (unless legacy controller or PCV)"]
    bud --> dim["make_acc_dimensions_offsetting_entry"]
    dim --> per["validate_accounting_period + validate_disabled_accounts"]
    per --> pgm["process_gl_map: cost center allocation, merge_similar_entries, toggle_debit_credit_if_negative"]
    pgm --> ple["create_payment_ledger_entry (not for PCV)"]
    ple --> save["save_entries: process_debit_credit_difference, freeze and PCV checks, make_entry per row"]
    save --> gle["GL Entry submit"]
    mge -->|"cancel=True"| rev["make_reverse_gl_entries"]
```

Details that are easy to get wrong:

- **Budget check** runs first and is skipped when `Accounts Settings.use_legacy_budget_controller` is set or the voucher is a Period Closing Voucher. After each row is saved, `make_entry` additionally calls `validate_expense_against_budget` (the legacy path) unless the call is a repost or a PCV.
- **Dimension offsetting**: for each enabled Accounting Dimension with `automatically_post_balancing_accounting_entry` for the company, if the dimension takes more than one value across the map, every row is mirrored to the dimension's offsetting account (split evenly across such dimensions) so each dimension value balances on its own.
- **Cost Center Allocation** (`distribute_gl_based_on_cost_center_allocation`) splits a row across the percentages of the latest submitted allocation valid on the posting date; the split uses cumulative rounding so the parts sum exactly. The round-off account row is not split but moved to the allocation's first cost center. Budget is validated against the main cost center before the split.
- **Merging** (`merge_similar_entries`) sums rows with the same key (`account`, `cost_center`, `party`, `party_type`, `voucher_detail_no`, `against_voucher(_type)`, `project`, `finance_book`, `voucher_no`, advance voucher fields and all accounting dimensions). Rows with `_skip_merge` are kept; zero rows are dropped except for Exchange Gain Or Loss journals. Sales Invoice passes `merge_entries=False` to `make_gl_entries` after merging itself in `get_gl_entries`, because POS rows must be added after the merge.
- **Balance tolerance** (`process_debit_credit_difference`): the debit/credit difference may be up to `5 / 10^precision` for Journal Entry and Payment Entry, and `0.5` for other vouchers. A difference of at least one smallest unit is booked to the Company's round-off account and cost center (`make_round_off_gle`); opening entries use `round_off_for_opening`. Anything over the tolerance raises. Exchange Gain Or Loss journals are exempt from the check.
- **Guards in `save_entries`**: `validate_cwip_accounts` (Journal Entries may not touch Capital Work in Progress accounts when any Asset Category enables CWIP), `check_freezing_date` (`Company.accounts_frozen_till_date`; the Administrator does not bypass it), `validate_against_pcv` (nothing may be posted on or before the latest submitted Period Closing Voucher's end date, and opening entries are refused once a PCV exists) and `validate_allowed_dimensions` (Accounting Dimension Filter rules per account).
- **Row-level validation** lives on `GLEntry` (`erpnext/accounts/doctype/gl_entry/gl_entry.py`): `validate` requires a cost center on Profit and Loss accounts, a party on Receivable/Payable accounts, and non-zero amounts; `on_update` checks frozen accounts, `balance_must_be` and mandatory dimensions, then calls `update_outstanding_amt` for non-receivable/payable accounts posted against an invoice or Journal Entry. `GLEntry.on_cancel` always throws: individual GL Entries cannot be cancelled. `autoname` forces hash names so no series counter row is locked per insert. Indexes are added in `on_doctype_update`.

### Cancellation

`make_reverse_gl_entries` (`erpnext/accounts/general_ledger.py:724`) loads the voucher's uncancelled GL Entries `FOR UPDATE`, writes Payment Ledger reversals, re-runs the accounting-period, freeze and PCV checks, then flags the originals `is_cancelled = 1` and inserts mirror rows with debit and credit swapped and remarks "On cancellation of ...". With **Accounts Settings `enable_immutable_ledger`** (`is_immutable_ledger_enabled`, `erpnext/accounts/utils.py:2902`) the originals are not flagged: the reversal rows are inserted with `is_cancelled = 0` and posted on the day of cancellation (or the given `posting_date`) instead of the original date. `partial_cancel` (used by the advance-in-separate-account feature) only cancels rows that match a given `voucher_detail_no`.

### Payment Ledger

`create_payment_ledger_entry` (`erpnext/accounts/utils.py:2248`) derives Payment Ledger Entry rows (and `Advance Payment Ledger Entry` rows for advances) from the GL map. On cancellation it marks the matching rows `delinked` rather than deleting them (or, with the immutable ledger, inserts new rows). `QueryPaymentLedger` (line 2429) computes per-voucher outstanding with a common table expression; `update_voucher_outstanding` (line 2277) writes the result to `outstanding_amount`, syncs Payment Schedule terms through `sync_payment_schedule_outstanding` (earliest due terms cleared first, restored latest first), updates linked Dunnings and refreshes the status. The invoice's `outstanding_amount` is therefore derived from this ledger, not edited by hand. `reconcile_against_document` (line 510) is the shared writer for reconciliation.

Stock vouchers have their GL re-derived with `repost_gle_for_stock_vouchers` (`erpnext/accounts/utils.py:1771`) when the stock ledger is reposted (see [Stock](stock.md)).

## Payment Entry

`PaymentEntry(AccountsController)` (`erpnext/accounts/doctype/payment_entry/payment_entry.py:68`).

- `validate` is a long ordered pipeline (line 178): mode of payment, party account, missing values, liability account for advances, reference details, exchange rates, `validate_reference_documents`, dunning deductions, amounts, taxes, duplicate and outstanding checks, then `PaymentTaxWithholding(self).on_validate()` and status.
- `on_submit` (line 266): throws if `difference_amount` is non-zero, runs withholding, updates Payment Requests and payment schedules, calls `make_gl_entries`, `update_outstanding_amounts`, links Dunnings and triggers subscription invoice refresh.
- **Exchange gain/loss** is not a separate voucher here: `set_exchange_gain_loss` (line 1330) keeps exactly one `deductions` row flagged `is_exchange_gain_loss`, using the Company's `exchange_gain_loss_account`, and `set_difference_amount` subtracts all deduction rows when computing the difference.
- **Dunning deductions** (`validate_dunning_deductions`) must be negative rows on the Dunning's income account, only for a Customer "Receive" payment, and the Dunning must be submitted and not already settled by a successor.
- **Edits after submit**: `on_update_after_submit` calls `repost_accounting_entries` when reference/tax/deduction tables changed, unless the reconciliation tool set `ignore_reposting_on_reconciliation`.
- `set_liability_account` / `book_advance_payments_in_separate_party_account` on the Company switch advances against Sales/Purchase Orders to a liability account; `make_advance_gl_entries` and `add_advance_gl_for_reference` book and later move them.
- `get_payment_entry` (line 3168) is the mapper that creates a Payment Entry from an invoice or order, and applies early-payment discounts (`apply_early_payment_discount`).

## Payment Reconciliation (a virtual doctype)

`PaymentReconciliation` (`erpnext/accounts/doctype/payment_reconciliation/payment_reconciliation.py:29`) has no table. `load_from_db` fabricates a document with default filters, and `save`, `db_insert`, `db_update`, `delete`, `get_list` are no-ops. `get_unreconciled_entries` pulls candidate payments (Payment Entry, Journal Entry, return invoices, credit/debit notes) and open invoices from the Payment Ledger, `allocate_entries` matches them, and `reconcile` → `reconcile_allocations` calls `reconcile_against_document` for payment and journal references and `reconcile_dr_cr_note` for invoice-vs-credit-note pairs. When `Accounts Settings.auto_reconcile_payments` is on it refuses to run while an `Auto Reconcile` job with the same filters is running (`Process Payment Reconciliation` is the background variant).

## Sales Invoice

`SalesInvoice(SellingController)` (`erpnext/accounts/doctype/sales_invoice/sales_invoice.py:93`). The ordering of `on_submit` (line 538) is deliberate:

1. Authorization Control, `SalesTaxWithholding`, status updaters on Sales Order and Delivery Note.
2. If `update_stock`: serial/batch bundles, stock reservations, then `update_stock_ledger` (must follow the prevdoc update because reserved qty in Bin depends on delivered qty).
3. Asset split/depreciation/disposal values for asset items.
4. `make_gl_entries` (comment: "this sequence because outstanding may get -ve").
5. `repost_future_sle_and_gle` for stock invoices, credit-limit and overdue-billing checks, Timesheet linking, project updates (when Selling Settings `sales_update_frequency` is "Each Transaction"), coupon use count and loyalty points.

`get_gl_entries` (line 1958) assembles customer, tax, internal-transfer, item, precision-loss and discount rows, applies regional hooks (`make_regional_gl_entries`), merges, then adds loyalty redemption, POS, write-off and rounding rows. `outstanding_amount` updating is deferred (`update_outstanding="No"`) for POS, write-off and loyalty redemptions and applied afterwards through `update_voucher_outstanding`. Returns (`is_return`, `return_against`), inter-company counterpart creation (`make_inter_company_purchase_invoice`) and dunning creation (`create_dunning`) live in the same file. `POS Invoice` is a separate doctype merged into a consolidated Sales Invoice by `POS Invoice Merge Log` at `POS Closing Entry` time.

## Period Closing Voucher

`PeriodClosingVoucher` (`erpnext/accounts/doctype/period_closing_voucher/period_closing_voucher.py:29`) closes P&L balances into a closing account.

- `before_submit` is stricter than its name suggests: when the company uses perpetual inventory and there are Stock Ledger Entries up to the period end, the balance of `Stock` type accounts must match the Stock Balance value within a tolerance (`STOCK_VALUE_TOLERANCE_PERCENT`; an accepted difference is stored in `stock_value_difference`), and a completed, fresh submitted `Stock Closing Entry` for the whole company with `to_date` equal to the period end is required.
- `on_submit` creates a `Process Period Closing Voucher` document and submits it (background, chunked processing), unless `Accounts Settings.use_legacy_controller_for_pcv` is set, in which case `make_gl_entries` posts directly (enqueued when `GL Entry` has more than 100,000 estimated rows). `gle_processing_status` tracks progress.
- It also writes `Account Closing Balance` rows (`get_account_closing_balances`), which reports use as opening balances. `on_cancel` blocks if a later PCV exists, reverses GL with `posting_date = period_end_date`, and deletes closing balances.

## Repost Accounting Ledger

`erpnext/accounts/doctype/repost_accounting_ledger/repost_accounting_ledger.py` is the user-triggered way to regenerate GL for submitted vouchers. `on_submit` calls `start_repost`, which locks the status row, derives a unique job id (`repost_accounting_ledger::<name>`) and enqueues `repost` on the `long` queue (timeout 1500 s, deduplicated; run inline in tests). `repost` locks every pending voucher (file locks via `doc.lock()`), then reposts them one by one inside a savepoint, committing after each, recording per-voucher status (`Reposted`, `Failed`, `Skipped` for cancelled) and a traceback. Overall status is `Completed`, `Partially Reposted` or `Failed` (`_derive_status`), and a retry skips already handled vouchers. Invoices are reposted by faking `docstatus = 2` to reverse, then `docstatus = 1` to repost (unless `delete_cancelled_entries` removes the old rows outright); Payment Entry and Journal Entry call `make_gl_entries(cancel=1)` then `make_gl_entries()`; any other doctype listed in the `repost_allowed_doctypes` hook is reposted through its `make_gl_entries`. Deferred accounting and closed fiscal years are validated first.

## Journal Entry

`JournalEntry(AccountsController)` (`erpnext/accounts/doctype/journal_entry/journal_entry.py:44`) is also the vehicle for system-generated postings: depreciation entries (`update_asset_on_depreciation`, `update_asset_on_disposal`), inter-company journals, invoice discounting status changes and exchange gain/loss (`system_generated_gain_loss`). `build_gl_map` (line 1170) creates one GL row per account line; periodic-accounting journals check stock accounts (`validate_stock_accounts`, `get_balance_for_periodic_accounting`). Helpers `get_payment_entry_against_invoice` / `get_payment_entry_against_order` pre-fill bank entries.

## Budgets

`Budget` (`erpnext/accounts/doctype/budget/budget.py:55`) is per account and per one dimension (cost center, project or an accounting dimension) over a range of fiscal years, with distribution rows (`allocate_budget`, `get_budget_periods`) and separate actions (Stop/Warn/Ignore) for annual and accumulated monthly overruns on Material Requests, Purchase Orders and actual expenses. `validate_expense_against_budget` (line 411) only considers Expense root-type accounts, walks tree doctypes with `lft`/`rgt`, and calls `claim_budgets` for rows with a Stop action: it compares `commitment_version` before and after a `FOR UPDATE` read and raises `BudgetCheckConflictError` (a retryable error) if another transaction changed it, then bumps the version, serialising concurrent spends. `revise_budget` is the whitelisted revision entry point. The newer `BudgetValidation` class lives in `erpnext/controllers/budget_controller.py`.

## Pricing Rule

`erpnext/accounts/doctype/pricing_rule/pricing_rule.py`: `apply_pricing_rule` takes a context with an `items` list and returns one result per item through `get_pricing_rule_for_item` (skipped for Material Request, free items and when `ignore_pricing_rule` is set, in which case previously applied rules are reset). `select_pricing_rules` finds candidates (matching in `erpnext/accounts/doctype/pricing_rule/utils.py`), `apply_price_discount_rule`, `apply_pricing_rule_margin` and product-discount rules (free items) apply them, and rules that no longer match are reported with `notify_removed_pricing_rules` on validate. `validate_pricing_context` and the price-list helpers enforce that buying/selling price lists fit the transaction side.

## Subscription

`Subscription` (`erpnext/accounts/doctype/subscription/subscription.py:42`) is driven by `process` (line 604), called per subscription by `process_all` from the daily `Process Subscription` job. It generates an invoice only when the current period has none and `can_generate_new_invoice` holds: not cancelled, no outstanding invoice (unless `generate_new_invoices_past_due_date`), today is at or after the trigger date, and today is no later than one billing cycle past the period end (so a long gap does not bill many cycles in a single call). Status (`set_subscription_status`) goes Trialing, Completed, Grace Period, then Unpaid or Cancelled according to Subscription Settings `grace_period` and `cancel_after_grace`. `cancel_at_period_end` cancels once the ending period has passed. `update_subscription_on_invoice_update` (in `utils.py`) refreshes status when a linked invoice changes.

## Ledger health

`run_ledger_health_checks` (`erpnext/accounts/utils.py:2779`, daily) is a no-op unless `Ledger Health Monitor.enable_health_monitor` is set; it executes the "Voucher-wise Balance" and "General and Payment Ledger Comparison" reports per configured company and records mismatching vouchers.

## Print formats

`erpnext/accounts/print_format/` holds 39 standard `Print Format` records, each a JSON file only (no Python); 38 of them declare `print_format_type` `Jinja` or `JS`. Two kinds exist:

- **Document formats** (`doc_type` set, `print_format_type` `Jinja`): invoice and POS variants (classic, modern, bordered, modern with images; for example `sales_invoice_modern` on Sales Invoice), `credit_note` (on Journal Entry) and `sales_invoice_return`, voucher and auditing formats, `cheque_printing_format`, `dunning_letter` (on Dunning). They carry an `html` Jinja template, and some also a legacy `format_data` field list (`credit_note`).
- **Report formats** (17 files with `print_format_for: "Report"`): `accounts_receivable_standard`, `accounts_payable_standard` and their summaries, `balance_sheet_standard`, `cash_flow_statement_standard`, `p&l_statement_standard`, `trial_balance_standard`, `general_ledger_standard`, `day_book`, `sales_register`, `purchase_register`, `statement_of_account`, bill-wise pending and balance confirmation formats. `accounts_receivable_standard` is a custom format using client-side JS templating (`{%= ... %}`) over `data`, `filters` and `report`, with `print_format_type: "JS"` and `pdf_generator: "chrome"`; the other report formats were not opened individually.

## Scheduled and background work

From `scheduler_events` in `erpnext/hooks.py`:

- `erpnext.accounts.deferred_revenue.process_deferred_accounting` (monthly_long)
- `erpnext.accounts.utils.auto_create_exchange_rate_revaluation_{daily,weekly,monthly}`
- `erpnext.accounts.utils.run_ledger_health_checks` (daily)
- `erpnext.accounts.doctype.process_subscription.process_subscription.create_subscription_process` (daily)
- `erpnext.accounts.doctype.process_statement_of_accounts.process_statement_of_accounts.send_auto_email` (daily)
- `erpnext.accounts.doctype.fiscal_year.fiscal_year.auto_create_fiscal_year` (daily)
- `erpnext.accounts.doctype.bank_transaction_rule.bank_transaction_rule.scheduler_run_rule_evaluation` (hourly maintenance)

## Hooks that reach into this module

`doc_events` validates every period-closing doctype against Accounting Periods (`validate_accounting_period_on_doc_save`); `accounting_dimension_doctypes` lists ~55 doctypes that receive dynamic dimension custom fields; `bank_reconciliation_doctypes` lists Payment Entry, Journal Entry, Purchase Invoice and Sales Invoice; `get_matching_queries` and the `get_*_for_bank_*` hooks let other apps extend reconciliation. `auto_cancel_exempted_doctypes` exempts Payment Entry from auto-cancel on cancel-all.

## Non-obvious behaviour

- GL Entry rows are never edited by vouchers; cancellation + repost is the update path (`repost_allowed_doctypes` lists the vouchers that support it).
- Two accounting-period mechanisms exist: `Accounting Period` closes selected document types for a date range (exempt role possible), whereas a submitted `Period Closing Voucher` blocks all postings on or before its end date.
- Currency exchange rates come from a configurable provider; see [Platform and supporting modules](platform-modules.md) and [Interfaces](../interfaces.md).
- The Italian and UAE localisations hook into invoice validate/submit via [Regional](regional.md).
