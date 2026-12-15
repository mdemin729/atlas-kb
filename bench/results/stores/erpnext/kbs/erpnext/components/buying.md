---
title: Buying (procurement)
summary: Procurement - Supplier holds, Purchase Order status updaters, subcontracting and drop ship, RFQ with portal quoting, Supplier Quotation, Supplier Scorecard standings, reports.
order: 110
sources:
  - erpnext/buying
---

# Buying (procurement)

`erpnext/buying/` (about 130 files) holds supplier-side documents up to the order. Receipts and Material Requests live in [Stock](stock.md), invoices in [Accounts](accounts.md). Orders, quotations and RFQ inherit `BuyingController` ([Controllers](controllers.md)).

## Doctypes

| Doctype | Notes |
| --- | --- |
| `Supplier` | `Supplier(TransactionBase)` (`erpnext/buying/doctype/supplier/supplier.py:29`). See below. Has a `patches/` subfolder (`migrate_supplier_portal_users.py`). |
| `Purchase Order` / `Purchase Order Item` / `Purchase Order Item Supplied` | `PurchaseOrder(BuyingController)` (`erpnext/buying/doctype/purchase_order/purchase_order.py:41`). Mappers: `make_purchase_receipt`, `make_purchase_invoice`, `make_purchase_invoice_from_portal`, `make_inter_company_sales_order`, `make_subcontracting_order`. |
| `Request for Quotation` (+ item, supplier) | `RequestforQuotation(BuyingController)` (`erpnext/buying/doctype/request_for_quotation/request_for_quotation.py:33`). |
| `Supplier Quotation` / `Item` | `SupplierQuotation(BuyingController)`. |
| `Supplier Scorecard` and `*_period`, `*_criteria`, `*_standing`, `*_variable`, `*_scoring_*` | Periodic scoring of suppliers. |
| `Customer Number At Supplier`, `Purchase Receipt Item Supplied`, `Buying Settings` | Child tables and configuration. `Buying Settings` carries `backflush_raw_materials_of_subcontract_based_on`, `over_transfer_allowance`, `allow_zero_qty_in_*`, `disable_last_purchase_rate` and `auto_create_subcontracting_order`. |

Print formats: purchase order and RFQ in classic/modern/bordered/with-images styles, "drop shipping format", "purchase orders outstanding" (`erpnext/buying/print_format/`, JSON only).

## Supplier

- **Holds**: `on_hold` with `hold_type` (All, Invoices, Payments) and optional `release_date`; `is_blocked_for(hold_type)` is true while the hold applies today (`before_save` defaults the type to All and clears the release date when the hold is removed). `AccountsController.ensure_supplier_is_not_blocked` (`erpnext/controllers/accounts_controller.py:208`) calls it with a scope per document: Purchase Order and Purchase Invoice are held by "Invoices", Purchase Receipt, Supplier Quotation and RFQ (every supplier row) by "All", a Payment Entry to a Supplier by "Payments" (see [Accounts](accounts.md)); returns are exempt.
- `validate` checks the naming series when naming by series, party accounts, default buying price list, non-group supplier group, that primary contact and address are really linked to this supplier, **at most one enabled internal supplier per represented company** (`validate_internal_supplier`), and gives portal users the `Supplier` role (`add_role_for_user`, only a System Manager can actually grant it). `on_update` creates a primary Contact and Address from the quick-entry fields and links portal users to contacts. `autoname` follows the global `supp_master_name` (Supplier Name, Naming Series or the doctype's naming options).
- Scorecard flags (`prevent_pos`, `warn_pos`, `prevent_rfqs`, `warn_rfqs`) are written onto the Supplier by the scorecard (below).

## Purchase Order

- `validate` (line 218) after `BuyingController.validate`: status, `validate_supplier` (blocked or warned by scorecard standing: `prevent_pos` throws, `warn_pos` shows a message), schedule dates, items, last purchase rate per row (skipped when `Buying Settings.disable_last_purchase_rate`), links to Material Request, subcontracting checks, minimum order qty per item (error when below, a toast when above only by purchase-UOM rounding), blanket order limits, inter-company party. With `allow_zero_qty_in_purchase_order`, rows with zero qty make the order a "unit price" order.
- **Subcontracting has two flows**: the old one (`is_old_subcontracting_flow`: BOM per row, raw materials supplied rows) and the new one where each row is a service item with `fg_item` and `fg_item_qty` (must be a sub-contracted item with a default BOM). `set_service_items_for_finished_goods` fills the service item from a Subcontracting BOM; `auto_create_subcontracting_order` (Buying Settings) creates the [Subcontracting](subcontracting.md) Order on submit via `make_subcontracting_order`; the PO's items cannot be updated after a non-cancelled Subcontracting Order exists (`can_update_items`); closing the PO closes its Subcontracting Orders but reopening leaves them closed.
- **Status updaters** (`on_submit`, line 573): updates previous documents (Material Request ordered qty, Supplier Quotation status via `update_prevdoc_status`), Bin requested and ordered qty (`update_requested_qty`, `update_ordered_qty`; not for drop-ship rows), Sales Order `ordered_qty` for POs raised against a Sales Order (`get_sales_order_status_updater`, including Packed Items), Production Plan sub-assembly `ordered_qty` for plan-originated POs, reserved qty for subcontract, budget validation, approving authority, blanket order quantities and the inter-company counterpart. `on_cancel` reverses these and sets status `Cancelled`.
- **Drop ship**: `delivered_by_supplier` rows do not touch Bin; `update_dropship_received_qty` (whitelisted) records receipts and `update_delivered_qty_in_sales_order` refreshes the Sales Order.
- `close_or_unclose_purchase_orders` (POST) checks submit permission per order; closing is allowed only while receiving or billing is incomplete.

## Request for Quotation and portal quoting

- `validate` rejects duplicate suppliers, blocked suppliers and suppliers whose scorecard sets `prevent_rfqs` (or warns for `warn_rfqs`), validates frozen/disabled parties, fills each supplier's contact and email from the default contact (and clears the previous supplier's contact when the supplier changed). With `allow_zero_qty_in_request_for_quotation`, zero-qty rows are allowed.
- `on_submit` sets status `Submitted`, resets each supplier row (`email_sent = 0`, `quote_status = "Pending"`) and calls `send_to_supplier`: for each supplier row with `send_email` it creates or finds a portal **Website User** (`update_supplier_contact` -> `create_user`, welcome email with a link to the RFQ), links the Contact and adds the user to the Supplier's `portal_users` (`can_link_portal_user` only allows a Website User that belongs to no other party), updates supplier part numbers and sends the mail. `send_supplier_emails` re-sends and requires the RFQ portal menu item to be enabled.
- `create_supplier_quotation` is the portal endpoint (POST): the caller must be a portal user of the supplier, the RFQ must be submitted with that supplier invited, and only one non-cancelled Supplier Quotation per supplier and RFQ may exist (RFQ row locked `FOR UPDATE`). Item, UOM and warehouse come from the RFQ row; only quantity and rate come from the supplier. Pricing rules are ignored (`ignore_pricing_rule = 1`) and a typed rate of zero becomes a 100% discount so the price list rate does not replace it. `make_supplier_quotation_from_rfq` is the desk mapper.
- `update_rfq_supplier_status` marks a supplier row `Received` only when every RFQ item has a submitted quotation line from that supplier.

## Supplier Quotation

`validate_valid_till` requires `valid_till >= transaction_date`. Status is `Draft`, `Submitted`, `Partially Ordered`, `Ordered` (derived from `ordered_qty` per row, `get_ordered_status`), `Stopped`, `Cancelled` or `Expired`. `on_submit`/`on_cancel` update the RFQ's supplier `quote_status`. `set_expired_status` (daily) sets submitted quotations whose `valid_till` has passed to `Expired` unless a submitted Purchase Order references them. Mappers: `make_purchase_order`, `make_purchase_invoice`, `make_quotation`.

## Supplier Scorecard

`SupplierScorecard` (`erpnext/buying/doctype/supplier_scorecard/supplier_scorecard.py:23`) scores a supplier per `period` (Per Week, Per Month, Per Year) from the supplier's creation date. `create_scorecard_periods` inserts and submits one `Supplier Scorecard Period` for each elapsed period not already covered (all periods are generated from the supplier's creation date, so a new scorecard backfills history). `calculate_total_score` combines submitted periods newest first with the configurable `weighting_function` (a formula with `{period_number}` and `{total_score}` placeholders, evaluated per period against a 100-point maximum) into `supplier_score` (100 when there is no history). `validate_standings` requires non-overlapping standings covering 0 to 100 and `validate_criteria_weights` requires weights summing to 100. `update_standing` picks the standing containing the score and copies its flags (`prevent_pos`, `warn_pos`, `prevent_rfqs`, `warn_rfqs`) onto the Supplier; a status change emails the configured employee and/or supplier (`notify_standing`). `refresh_scorecards` (daily, each scorecard in a savepoint so one failure does not stop the rest) re-creates missing periods; `make_default_records` seeds default variables and standings during the setup wizard ([Setup](setup.md)).

## Document chain

Material Request -> RFQ -> Supplier Quotation -> Purchase Order -> Purchase Receipt -> Purchase Invoice (-> Payment Entry). Each arrow is a `make_*` mapper (`erpnext/stock/doctype/material_request/material_request.py` has `make_request_for_quotation`, `make_supplier_quotation`, `make_purchase_order`; the PO has `make_purchase_receipt` and `make_purchase_invoice`). Opportunities in [CRM](crm.md) can also create RFQs and Supplier Quotations (`erpnext/crm/doctype/opportunity/opportunity.py`).

For subcontracting, a Purchase Order whose items are service items for finished goods (`is_subcontracted`) spawns a Subcontracting Order (`make_subcontracting_order`, `purchase_order.py:1120`).

## Reports

`erpnext/buying/report/` has ten reports: `purchase_analytics`, `purchase_order_analysis`, `purchase_order_trends`, `item_wise_purchase_history`, `procurement_tracker`, `requested_items_to_order_and_receive`, `supplier_quotation_comparison`, `subcontract_order_summary`, `subcontracted_item_to_be_received`, `subcontracted_raw_materials_to_be_transferred`. They share the report convention described in [Accounts reports](accounts-reports.md); the purchase-trends filters use `erpnext/public/js/purchase_trends_filters.js`.

## Portal

Suppliers see `/rfq`, `/supplier-quotations`, `/purchase-orders`, `/purchase-invoices` via `website_route_rules` and `standard_portal_menu_items` in `erpnext/hooks.py`, with row-level access through `has_website_permission` (`erpnext/controllers/website_list_for_contact.py`).
