---
title: Transaction controllers
summary: The shared Python base classes (AccountsController, StockController, BuyingController, SellingController, SubcontractingController) and helpers that every ERPNext transaction doctype inherits.
order: 10
sources:
  - erpnext/controllers
  - erpnext/utilities/transaction_base.py
  - erpnext/__init__.py
---

# Transaction controllers

`erpnext/controllers/` holds the server-side behaviour shared by almost all submittable documents (invoices, orders, receipts, stock entries). Doctype classes such as `SalesInvoice` or `PurchaseOrder` stay thin because totals, taxes, ledger posting, status roll-up and mapping live here.

## Class hierarchy

```mermaid
flowchart TD
    doc["frappe.model.document.Document"] --> tb["TransactionBase<br/>erpnext/utilities/transaction_base.py"]
    tb --> ac["AccountsController<br/>accounts_controller.py"]
    ac --> sc["StockController<br/>stock_controller.py"]
    sc --> sell["SellingController<br/>selling_controller.py"]
    sc --> sub["SubcontractingController<br/>subcontracting_controller.py"]
    sub --> buy["BuyingController<br/>buying_controller.py"]
    doc --> su["StatusUpdater<br/>status_updater.py"]
    sell --> so["SalesOrder, Quotation, DeliveryNote, SalesInvoice, Lead"]
    buy --> po["PurchaseOrder, PurchaseReceipt, SupplierQuotation, MaterialRequest, RFQ"]
    ac --> pe["PaymentEntry, Asset, AssetRepair"]
    sc --> se["StockEntry, AssetCapitalization"]
    sub --> scr["SubcontractingOrder, SubcontractingReceipt"]
```

The inheritance is verifiable from the class lines: `class AccountsController(TransactionBase)` (`erpnext/controllers/accounts_controller.py:134`), `class StockController(AccountsController)` (`erpnext/controllers/stock_controller.py:126`), `class SellingController(StockController)` (`erpnext/controllers/selling_controller.py:25`), `class SubcontractingController(StockController)` (`erpnext/controllers/subcontracting_controller.py:40`), `class BuyingController(SubcontractingController)` (`erpnext/controllers/buying_controller.py:52`). `Asset` and `PaymentEntry` extend `AccountsController`; `StockEntry` extends `StockController` (and `SubcontractingInwardController`).

## Modules

| File | Responsibility |
| --- | --- |
| `erpnext/controllers/accounts_controller.py` | Largest module (5,500+ lines). Party/currency handling, payment schedule, advances, inter-company references (`COUNTERPART_REFERENCE`), item-detail defaults, repost of ledgers, whitelisted helpers for forms. |
| `erpnext/controllers/taxes_and_totals.py` | `calculate_taxes_and_totals`: net/gross rates, tax rows, discounts, rounding, multi-currency totals. Also `init_landed_taxes_and_totals`. `update_itemised_tax_data` is regionally overridable. |
| `erpnext/controllers/stock_controller.py` | Stock ledger posting (`update_stock_ledger`), GL entries for perpetual inventory, serial/batch bundles, quality-inspection rules, future-SLE checks and cache (`future_sle_exists`, `invalidate_future_sle_cache`). |
| `erpnext/controllers/status_updater.py` | `StatusUpdater`: percent-billed/received/delivered roll-ups across documents (`status_updater` dicts), over-allowance checks (`OverAllowanceError`), status computation (`get_status`). |
| `erpnext/controllers/selling_controller.py` | Sales team, commission, margin, delivery-warehouse and stock reservation checks for sales documents. |
| `erpnext/controllers/buying_controller.py` | Purchase-side valuation, landed-cost allocation of taxes, supplied items, asset creation from receipts (`get_linked_asset_qty`). |
| `erpnext/controllers/subcontracting_controller.py` | Raw-material bookkeeping for subcontracting; switches between old (Purchase Order) and new (Subcontracting Order) flows in `__init__`. See [Subcontracting](subcontracting.md). |
| `erpnext/controllers/subcontracting_inward_controller.py` | Mixin for the customer-supplied-material flow (`SubcontractingInwardController`). |
| `erpnext/controllers/sales_and_purchase_return.py` | Return validation and return-document mapping (`StockOverReturnError`, `get_rate_for_return`). |
| `erpnext/controllers/budget_controller.py` | `BudgetValidation`, called from `make_gl_entries` unless `use_legacy_budget_controller` is set. |
| `erpnext/controllers/item_variant.py` | Variant creation/validation from item attributes. |
| `erpnext/controllers/queries.py` | ~28 whitelisted link-field query functions (customer, supplier, item, warehouse, dimensions, etc.). |
| `erpnext/controllers/linked_company_permission.py` | `get_permission_query_conditions` / `has_permission` for doctypes that inherit permission from a linked company (wired in `erpnext/hooks.py`). |
| `erpnext/controllers/website_list_for_contact.py` | Portal list context and `has_website_permission` for customer/supplier portal doctypes. |
| `erpnext/controllers/mapper.py`, `trends.py`, `print_settings.py` | Document mapping helper, analytics-report base (`trends.py`), print-settings hook. |

## Typical lifecycle

A submittable document runs the same skeleton: `validate` (set defaults, compute totals via `calculate_taxes_and_totals`, validate with previous doc), `on_submit` (update previous documents' status through `StatusUpdater`, write stock ledger, write GL entries, update linked projects/orders), and `on_cancel` (reverse). `SalesInvoice.on_submit` (`erpnext/accounts/doctype/sales_invoice/sales_invoice.py:538`) is a representative example: it updates previous-document status, posts the stock ledger *before* GL entries ("this sequence because outstanding may get -ve"), then handles loyalty points, timesheets and inter-company links.

## Regional overrides

`erpnext.allow_regional` (`erpnext/__init__.py:136`) wraps a function so that `regional_overrides[<country>]` from hooks can replace it at runtime; `get_region(company)` returns the company's country. Controllers use this for `update_itemised_tax_data` and `validate_regional`. See [Regional](regional.md).

## Gotchas

- Many methods assume that `frappe.flags` and cached company values are populated; helpers in `erpnext/__init__.py` (`get_company_currency`, `is_perpetual_inventory_enabled`, `get_default_finance_book`) cache per request in `frappe.flags` / `frappe.local`.
- `SubcontractingController.validate` does not call `super().validate()` for Subcontracting Order/Receipt/Inward Order (`erpnext/controllers/subcontracting_controller.py:81`), so shared checks must be invoked explicitly (the receipt calls `validate_inventory_dimension_mandatory` itself).
- Related: [Accounts](accounts.md), [Stock](stock.md), [Selling](selling.md), [Buying](buying.md).
