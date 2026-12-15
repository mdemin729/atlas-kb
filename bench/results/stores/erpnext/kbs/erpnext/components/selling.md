---
title: Selling (doctypes and pages)
summary: Selling - Customer credit limit and overdue checks, Quotation, Sales Order (reservation, delivery schedules), Product Bundle, Proforma Invoice, Point of Sale and Sales Funnel pages.
order: 90
sources:
  - erpnext/selling/doctype
  - erpnext/selling/page
  - erpnext/selling/print_format
  - erpnext/selling/print_format_field_template
---

# Selling (doctypes and pages)

`erpnext/selling/doctype/` holds 22 doctype folders (about 75 files). The sales *invoice* lives in [Accounts](accounts.md) and the delivery note in [Stock](stock.md); selling owns the pre-invoice documents. Reports: [Selling reports](selling-reports.md). Quotation and Sales Order inherit `SellingController` ([Controllers](controllers.md)).

## Doctypes

| Doctype | Class and role |
| --- | --- |
| `Customer` | `Customer(TransactionBase)` (`erpnext/selling/doctype/customer/customer.py:38`). See below. `customer_overview.py` backs the overview tab (JS in `erpnext/public/js/customer_overview.js`). |
| `Customer Credit Limit`, `Party Specific Item`, `Supplier Number At Customer`, `Industry Type`, `Sales Partner Type`, `Sales Team` | Child tables and masters. `Party Specific Item` restricts which items a Customer (or Supplier) may use; `Opportunity.validate_party_specific_items` enforces it. |
| `Quotation` / `Quotation Item` | `Quotation(SellingController)` (`erpnext/selling/doctype/quotation/quotation.py:23`). See below. |
| `Sales Order` / `Sales Order Item` | `SalesOrder(SellingController)` (`erpnext/selling/doctype/sales_order/sales_order.py:84`). See below. |
| `Delivery Schedule Item` | Per-row split of a Sales Order line into dated delivery quantities. |
| `Product Bundle` / `Product Bundle Item` | Bundles of items sold as one line; exploded into packed items by `make_packing_list` during Quotation and Sales Order validate. |
| `Proforma Invoice` / `Proforma Invoice Item` | Pre-invoice documents derived from a submitted Sales Order, behind `Selling Settings.enable_proforma_invoice`. See below. |
| `Installation Note` | After-delivery installation record (`TransactionBase`). |
| `SMS Center`, `Selling Settings` | Bulk SMS and module configuration. |

## Customer

- `validate` (line 194): `validate_lead_not_converted` (a Lead may become only one Customer), customer group, rendered primary address, party accounts, one credit-limit row per company, `validate_credit_limit_on_change`, loyalty program and tier, default bank account, internal customer, that primary contact and address are linked to this customer, a Prospect already converted, portal-user roles, and that the sales team's `allocated_percentage` totals 100. `get_customer_group_details` (POST) copies accounts, credit limits (including `overdue_billing_threshold` and `bypass_credit_limit_check`), payment terms and default price list from the Customer Group.
- **Credit limit** (`check_credit_limit`, line 715): the limit comes from the Customer's `Customer Credit Limit` row for the company, else the Customer Group's row, else `Company.credit_limit` (`get_credit_limit_settings`); a bypass flag on either row skips the Sales Order credit check (`is_sales_order_credit_check_bypassed`). The exposure is `get_customer_outstanding` (line 921): net GL balance of the customer (`sum(debit) - sum(credit)`, optionally per cost center subtree) **plus** the unbilled part of submitted, non-closed Sales Orders (`base_grand_total x (100 - per_billed)/100`, or only the *delivered* unbilled share when `ignore_outstanding_sales_order` is set) **plus** delivered-but-unbilled Delivery Note value for notes not linked to a Sales Order or invoice (net of returns and billed qty). When exposure exceeds the limit, a user holding `Accounts Settings.credit_controller` passes; others get a message listing credit-controller users (default role "Sales Master Manager") and, if allowed to email the customer, a "Send Email" action (`send_emails`).
- **Overdue billing threshold** (`check_overdue_billing_threshold`, only when `Accounts Settings.enable_overdue_billing_threshold`): the overdue amount comes from the Payment Ledger (`get_outstanding_invoices_for_customer`) apportioned against past-due Payment Schedule terms (`get_overdue_portion`); exceeding the customer's or group's `overdue_billing_threshold` blocks unless the user has `role_allowed_to_bypass_overdue_billing`. Sales Invoice calls it on submit ([Accounts](accounts.md)).
- `is_customer_blocked` is true while `on_hold` and before `release_date`. Mappers: `make_quotation`, `make_opportunity`, `make_payment_entry`. `make_contact` and `make_address` create the primary contact and address (also used by Supplier).

## Quotation

- `validate` sets status, valid-till (default from `CRM Settings.default_valid_till` days after the transaction date; not before the transaction date), checks a Lead is enabled, validates coupon codes, sets the customer name for Customer, Lead, Prospect or CRM Deal parties, blanket-order limits, and builds the packing list. `before_submit` marks rows that have alternatives (`is_alternative` rows following a main row).
- **Status** is derived from Sales Orders: `get_ordered_status` returns `Open`, `Partially Ordered` or `Ordered` by comparing `ordered_qty` per row, counting only one row per alternatives set (the ordered one, else the main row). `on_submit` checks approving authority and sets the linked Opportunity to "Quotation" and refreshes the Lead; `on_cancel` returns them to Open.
- `make_sales_order` / `make_sales_invoice` refuse expired (`validate_quotation_expiry`) or Lost quotations, skip alternative rows, and **auto-create the Customer** when the party is a Lead or Prospect (`_make_customer` -> `create_customer_from_lead` / `create_customer_from_prospect`); a missing mandatory field stops with a message pointing to the Lead. `get_existing_customer_name` resolves an existing Customer through `lead_name`, `prospect_name` or `crm_deal` ([CRM](crm.md)).
- `set_expired_status` (daily) marks submitted quotations whose `valid_till` passed, and that no submitted Sales Order references, `Expired`, then refreshes their Opportunities (separate MariaDB and Postgres UPDATE statements).

## Sales Order

- `validate` (line 295) runs the controller validation then delivery dates, project/customer match, PO number uniqueness, UOM integer rules, warehouses, drop shipping, reserved stock, serial-number-based delivery, blanket order limits, inter-company parties, coupon codes, `make_packing_list`, previous-document links and subcontracting FG items, and defaults `billing_status` ("Not Billed"), `delivery_status` ("Not Delivered") and `advance_payment_status` ("Not Requested"). With `Selling Settings.allow_zero_qty_in_sales_order`, zero-qty rows make the order a "unit price" order (`has_unit_price_items`).
- `on_submit` (line 599): previous-document status, credit check (`check_credit_limit`, skipped for bypass customers), Bin `reserved_qty` (`update_reserved_qty`, one update per item-warehouse, using packed rows instead of the bundle row when present, skipping drop-ship rows), removal of orphan Delivery Schedule Items, approving authority, project sales refresh (only with `sales_update_frequency = "Each Transaction"`), blanket orders, inter-company link, coupon use count, and `_create_stock_reservation_entries` when `reserve_stock` is on and the order is not subcontracted. `on_cancel` refuses a Closed order, requires linked draft Sales Invoices to be deleted first (`check_nextdoc_docstatus`), and reverses reservations, coupon use and the inter-company link. `on_update_after_submit` re-checks credit and refreshes projects named before and after.
- `update_status` (Hold / Close / Draft): closing is refused while stock is reserved (`validate_no_reserved_stock`), reopening re-checks blanket orders and, from Draft, the credit limit; closing also closes linked `Subcontracting Inward Order`s but reopening does not reopen them.
- **Delivery schedules**: `create_delivery_schedule` (whitelisted) replaces a row's `Delivery Schedule Item` rows after checking the total does not exceed the row qty (it trusts only the server-side row), sets the row's delivery date to the earliest, and `sync_schedule_with_item` rescales schedules when qty or UOM changes.
- **Creators** (all whitelisted in `sales_order.py`): `make_delivery_note`, `make_sales_invoice` (skips amounts already billed, handles credit-note returns and `get_potentially_billable_sales_orders` for bulk invoicing), `make_material_request`, `make_purchase_order` (per supplier, including drop ship), `make_work_orders`, `make_production_plan`, `make_project`, `make_maintenance_schedule`, `make_maintenance_visit`, `make_raw_material_request`, `make_inter_company_purchase_order`, `create_pick_list`, `make_subcontracting_inward_order`, plus `close_or_unclose_sales_orders` and `update_status`. The Sales Order is the hub from which Stock, Manufacturing, Projects and Subcontracting documents are mapped.

## Proforma Invoice

`ProformaInvoice` (`erpnext/selling/doctype/proforma_invoice/proforma_invoice.py:15`) is not an accounting document: it picks quantities or amounts of lines of a submitted Sales Order (`based_on` Quantity or Amount; each Sales Order line at most once per document, `so_detail`), copies item data from the order, and on submit renders a PDF of an in-memory *copy* of the Sales Order restricted to those lines (`get_sales_order_copy`: qty and rate set per line, pricing rules and discounts cleared, order-level fixed discount and Actual-type charges prorated by the proformed share, totals via `ProformaTotals`, a subclass of `calculate_taxes_and_totals`). The PDF is attached privately and `grand_total` stored; amended documents are refused (create a new one). `get_proformed_totals` sums issued proformas per line so the creation dialog (`get_sales_order_items`, `make_proforma_invoice`) can show remaining quantity. `send_proforma_email` mails the stored PDF using the `proforma_email_template`. Sales Order's `onload` passes `enable_proforma_invoice` and the default print format to the form because Sales Users cannot read Selling Settings; client script `erpnext/public/js/sales_order_proforma.js` is registered as `doctype_js["Sales Order"]`.

## Product Bundle

`ProductBundle` (`erpnext/selling/doctype/product_bundle/product_bundle.py:12`) is named after its parent item (`new_item_code`), which must not be a stock item or fixed asset; children may not include the parent or another enabled bundle, and the parent may not be a child of another enabled bundle (no nesting); component UOMs must be resolvable through the item's UOM table or a global conversion; quantities must be non-zero. Deletion is refused while submitted transactions reference the bundle item.

## Pages

| Page | Notes |
| --- | --- |
| `erpnext/selling/page/point_of_sale/` | `point_of_sale.py` serves the POS UI: `get_items` (paged, restricted by the POS Profile's item groups, `search_by_term` including barcode, serial and batch numbers via `search_for_serial_or_batch_or_barcode_number`), `check_opening_entry`, `create_opening_voucher`, `get_past_order_list`, `get_pos_profile_data`, `set_customer_info`, `get_customer_recent_transactions`; access is checked against the profile (`check_pos_profile_access`). The UI classes are in `pos_*.js` files bundled by `erpnext/public/js/point-of-sale.bundle.js` (see [Public client code](public-client.md)). |
| `erpnext/selling/page/sales_funnel/` | `get_funnel_data`, `get_pipeline_data`, `get_opp_by_utm_{source,campaign,medium}` aggregate Opportunities (see [CRM](crm.md)). |

## Print formats

`erpnext/selling/print_format/` has quotation and sales order formats (classic, modern, bordered, with images), POS invoice, proforma invoice and "sales orders outstanding"; `print_format_field_template/` has tax-table templates for Quotation and Sales Order.

## Customer portal

`website_route_rules` maps `/orders`, `/quotations`, `/invoices`, `/shipments` to the `order` page template (`erpnext/templates/pages/order.py`); `standard_portal_menu_items` lists them for the `Customer` role and `has_website_permission` uses `erpnext.controllers.website_list_for_contact`. See [Platform and supporting modules](platform-modules.md).
