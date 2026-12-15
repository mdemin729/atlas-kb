---
title: Subcontracting
summary: Subcontracting Order, Receipt, BOM and the inward-order flow - raw-material backflush modes, receipt costing and GL, reservations, the shared SubcontractingController.
order: 150
sources:
  - erpnext/subcontracting
  - erpnext/controllers/subcontracting_controller.py
  - erpnext/controllers/subcontracting_inward_controller.py
---

# Subcontracting

`erpnext/subcontracting/` (about 56 files) models work sent out to a supplier (outward) and work received from a customer (inward). In `hooks.py` the module is a *code-only module* shown inside the Manufacturing sidebar (`code_only_modules["Subcontracting"] = ["Manufacturing"]`).

## Doctypes

| Doctype | Role |
| --- | --- |
| `Subcontracting BOM` | `SubcontractingBOM` (`erpnext/subcontracting/doctype/subcontracting_bom/subcontracting_bom.py:13`) maps a service item to a finished good and its BOM. `validate` requires an enabled stock finished good flagged `is_sub_contracted_item` with a default BOM, a BOM that belongs to the item or its template and is active and submitted, a non-stock enabled service item, positive quantities, and **at most one active Subcontracting BOM per finished good**; `conversion_factor = service_item_qty / finished_good_qty`. `get_finished_good_bom` returns the active mapping's BOM, else the item's default BOM, else its template's. `get_subcontracting_boms_for_finished_goods` and `get_subcontracting_boms_for_service_item` are whitelisted; `sync_service_and_finished_good_qty` keeps quantities consistent (called from Sales Order and Purchase Order `before_validate`). |
| `Subcontracting Order` (+ item, service item, supplied item) | Created from a subcontracted Purchase Order (`make_subcontracting_order` in the PO). |
| `Subcontracting Receipt` (+ item, supplied item) | Receipt of finished goods from the supplier, consuming supplied raw materials; can generate a Purchase Receipt (`make_purchase_receipt`) and returns (`make_subcontract_return`, `make_subcontract_return_against_rejected_warehouse`). |
| `Subcontracting Inward Order` (+ item, received item, secondary item, service item) | New flow where a customer sends raw materials and the company manufactures for them; created from a Sales Order (`make_subcontracting_inward_order`). |

Reports (`erpnext/subcontracting/report/`): `subcontracted_items_to_be_delivered`, `subcontracted_raw_materials_to_be_received`, `subcontracting_inward_order_summary`, with shared `utils.py`.

## Shared controller

All three transaction doctypes subclass `SubcontractingController(StockController)` (`erpnext/controllers/subcontracting_controller.py:40`). The constructor selects a `subcontract_data` map:

| Condition | `order_doctype` | Supplied items table |
| --- | --- | --- |
| `is_old_subcontracting_flow` | `Purchase Order` | `Purchase Order Item Supplied` / `Purchase Receipt Item Supplied` |
| `doctype == "Subcontracting Inward Order"` | `Subcontracting Inward Order` | `received_items` |
| otherwise | `Subcontracting Order` | `Subcontracting Order Supplied Item` / `Subcontracting Receipt Supplied Item` |

So the legacy flow (raw materials tracked directly on the Purchase Order) still works beside the newer order/receipt flow. For these three doctypes `validate` calls `validate_items`, `create_raw_materials_supplied_or_received`, `validate_company_of_warehouses` and `set_valuation_rate_for_rm`; other doctypes fall through to `StockController.validate`. `Subcontracting Receipt.validate` calls `reset_supplied_items` first and explicitly re-invokes `validate_inventory_dimension_mandatory`, because the controller's `validate` does not reach `StockController.validate` for these doctypes.

### How supplied raw materials are determined

`create_raw_materials_supplied_or_received` rebuilds the supplied (or received) rows through `__set_supplied_or_received_items`. The method depends on **`Buying Settings.backflush_raw_materials_of_subcontract_based_on`** (forced to "Material Transferred for Subcontract" for anything but the new Subcontracting Order flow):

- **On the order itself**, and on receipts or returns when the setting is `BOM`: rows come from the BOM of each finished-good row (`_get_materials_from_bom`, exploded items optional, job-card materials when a Job Card is linked), scaled by `qty_consumed_per_unit x received qty x conversion_factor`.
- **Otherwise (Material Transferred for Subcontract)** on receipts: consumption comes from what was actually sent. `__get_transferred_items` reads submitted Stock Entries with purpose `Send to Subcontractor` (and returning `Material Transfer` entries, counted negative) linked to the order, `get_available_materials` nets what earlier receipts already consumed (including serial numbers and batches, `move_consumed_serial_nos`), and rows are allocated against the pending quantity to receive.
- A receipt **return** takes back what the original receipt consumed, at the rate and serial/batch identities it consumed them with (`get_returnable_raw_materials`, `get_consumed_rates_for_return`, `add_returned_raw_materials`, `validate_returned_raw_materials`); raw materials of rejected quantity return at zero rate. Supplied items rows keep `reference_name` = the finished-good row, and serial/batch bundles are created for consumption or, with `Stock Settings.use_serial_batch_fields`, batch fields are used instead.
- Rows are preserved across saves when the item table did not change (`__identify_change_in_item_table`, `__changed_name`), so manual edits to supplied items survive.

`update_stock_ledger` (line 1762) orders the ledger entries so supplied items leave the supplier warehouse *first* (negative `actual_qty`, `dependant_sle_voucher_detail_no` pointing at the finished-good row) and finished goods enter after, so a repost revalues raw materials before the goods made from them; rejected quantity is a separate entry into the rejected warehouse. `get_supplied_items_cost` sums consumed value per finished-good row (re-deriving the rate from the supplier warehouse ledger only for the old flow).

## Outward lifecycle

```mermaid
sequenceDiagram
    participant po as Purchase Order
    participant sco as Subcontracting Order
    participant se as Stock Entry
    participant scr as Subcontracting Receipt
    participant pr as Purchase Receipt
    po->>sco: make_subcontracting_order (service items plus FG rows)
    sco->>sco: on_submit status, PO subcontracted qty, raw material reservations
    sco->>se: Send to Subcontractor (raw materials to supplier warehouse)
    sco->>scr: make_subcontracting_receipt
    scr->>scr: on_submit stock ledger, GL entries, consumed supplied items
    scr->>pr: auto_create_purchase_receipt or make_purchase_receipt
```

### Subcontracting Order

- `validate` requires a Purchase Order flagged `is_subcontracted`, not the old flow, submitted, not Closed or On Hold and not already fully received (`validate_purchase_order_for_subcontracting`); supplier and company must equal the PO's; each finished-good row must match a PO row's `fg_item`; every finished-good row needs a service-item row whose item and rate match the PO (`validate_service_items`, `validate_rows_with_purchase_order`); service quantity is `fg qty x subcontracting_conversion_factor` (the factor is PO row `qty / fg_item_qty`); the supplied items' reserve warehouse may not be the supplier warehouse.
- **Costing**: `rate = rm_cost_per_qty + service_cost_per_qty + additional_cost_per_qty`; `rm_cost_per_qty` comes from the BOM's item base rates, `service_cost_per_qty` from the service item's company-currency amount.
- `on_submit` (line 141): `update_status`, `update_subcontracted_quantity_in_po` (writes `subcontracted_qty` on PO rows; a row fully covered by submitted orders is set to the full PO qty) and `make_raw_material_reservations` (when `reserve_stock`).
- **Status** (`update_status`, line 423): `Open`; `Partial Material Transferred` / `Material Transferred` by comparing required against `total_supplied_qty` per raw material across rows (`get_transfer_status`); `Partially Received` / `Completed` from `per_received`; `Closed` releases reservations (entries with transferred or consumed qty keep only the used part and give back the rest, `release_unused_reserved_qty`). It also refreshes Bin ordered and reserved-for-subcontract quantities and subcontracted qty on linked Work Orders.
- **Reservations** (`make_raw_material_reservations`): per supplied row a `Stock Reservation Entry` in the reserve warehouse; when the order comes from a Production Plan sub-assembly, existing plan reservations are *transferred* to the order instead of creating new ones; transfers by Stock Entry are reserved with `from_voucher` links ([Stock](stock.md)).

### Subcontracting Receipt

`SubcontractingReceipt` (`erpnext/subcontracting/doctype/subcontracting_receipt/subcontracting_receipt.py:39`).

- `before_validate` fills BOM, received qty and accounting defaults (expense account, cost center); `validate` rejects future posting dates, requires purchase orders sharing the same terms and taxes when they are combined (`can_combine_purchase_orders`), validates additional-cost accounts (company currency only) and that order costs are not repeated across receipts, then, on new documents, fetches secondary (by-product) rows from the BOM (`get_secondary_items`).
- `on_submit` (line 277): closed-order check, `validate_bom_required_qty` (unless a return, or the setting is Material Transferred and `validate_consumed_qty` is off: consumed raw materials must cover what the BOM needs for the received quantity, skipping BOMs that allow alternative items, else `BOMQuantityError`), status updaters, serial/batch bundles, reservations, **stock ledger**, consumed quantity back on the order, `make_gl_entries`, `repost_future_sle_and_gle`, status, optional `auto_create_purchase_receipt`, Job Card and Production Plan received quantity.
- **Costing** (`calculate_items_qty_and_amount`): finished-good `rate = rm_cost_per_qty + service_cost_per_qty + additional_cost_per_qty + landed cost per qty - secondary_items_cost_per_qty`; secondary items with valuation type `Valuation Rate` or `Manual` are valued at their own cost and deducted from the finished good, percentage-allocated ones take their share (`cost_allocation_per`) of the remaining basis; returns reuse the receipt's own per-unit figures so the return posts at receipt rate. The amount of rows with a BOM is based on the quantity used for costing (`get_qty_for_costing`, including process loss) times the rate.
- **GL entries** (`make_item_gl_entries`, line 1541, only with perpetual inventory): debit the warehouse's inventory account by the actual stock value difference of the row's ledger entry; credit the expense account for stock value minus the service cost; credit the service expense account for the service cost; any difference between the row amount and the stock value (`divisional_loss`) goes to the stock adjustment account against the expense account; supplied items credit the supplier warehouse's inventory account (`_make_supplied_items_gl_entries`, also when the row has no accepted qty); receipt-level `additional_costs` credit their expense accounts.
- Statuses: `Draft`, `Completed`, `Return`, `Return Issued` (original fully returned), `Cancelled`; a return updates the original's status and `returned_qty` on the order row.
- `make_purchase_receipt` (line 1830) builds a Purchase Receipt from one or more receipts (`add_po_items_to_pr`, charges merged by `merge_order_charges`); `validate_single_purchase_receipt` and `validate_no_purchase_receipt_made` stop a receipt being used twice.

## Inward (customer-supplied material)

`SubcontractingInwardOrder` (`erpnext/subcontracting/doctype/subcontracting_inward_order/subcontracting_inward_order.py:19`) is created from a Sales Order of subcontracted service items. `validate` requires the Sales Order not on hold or closed, a customer warehouse that belongs to the customer, at least one customer-provided raw material per finished good, and recomputes service items from the Sales Order rows (`qty x so qty / fg_item_qty`). `on_submit` updates status and writes `subcontracted_qty` on Sales Order rows.

- **Status** is derived from six percentages computed in `update_status`: raw material received (usable received over required), raw material returned, produced, process loss, delivered and returned; the status is `Open`, `Ongoing` (some customer material received), `Produced`, `Delivered` or `Returned` (each when its percentage reaches 100, checked from the end).
- `make_work_order` creates Work Orders for the pending quantity of each finished good (`get_pending_work_order_qty`); the Work Order references the inward order item and reservations for customer-provided material are transferred and released through `SubcontractingInwardController`. Creators for stock movements: `make_rm_stock_entry_inward` (Receive from Customer), `make_rm_return` (Return Raw Material to Customer), `make_subcontracting_delivery` and `make_subcontracting_return`.
- `SubcontractingInwardController` (`erpnext/controllers/subcontracting_inward_controller.py:19`) is a mixin used by `StockEntry`. It validates the Stock Entry purposes that may reference an inward order (Receive from Customer, Return Raw Material to Customer, Manufacture, Subcontracting Delivery, Subcontracting Return, Material Transfer for Manufacture; other purposes drop the reference), forbids duplicate customer-provided rows and item changes, ties rows to `scio_detail` rows, validates returns, deliveries, warehouses and batches, and on submit updates inward order items, received items, secondary items, reservations and status; on cancel it blocks cancellations that would break later manufacture or delivery entries.

## Settings that matter

`Buying Settings.backflush_raw_materials_of_subcontract_based_on`, `Buying Settings.over_transfer_allowance` and `Stock Settings.over_delivery_receipt_allowance` are exposed to the order form in `onload` (`Selling Settings.allow_delivery_of_overproduced_qty` for the inward order). `Subcontracting Receipt` and `Subcontracting Order` / `Item` appear in `accounting_dimension_doctypes`; `Subcontracting Receipt` is in `period_closing_doctypes`.

See also [Buying](buying.md), [Selling](selling.md), [Stock](stock.md) and [Manufacturing](manufacturing.md).
