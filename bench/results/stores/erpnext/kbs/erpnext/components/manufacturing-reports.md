---
title: Manufacturing reports
summary: Manufacturing reports - MRP report netting demand against stock and supply and creating orders, exponential-smoothing forecast, work order summary, production planning.
order: 80
sources:
  - erpnext/manufacturing/report
---

# Manufacturing reports

`erpnext/manufacturing/report/` holds 21 report folders (about 76 source files including filter JS, JSON definitions and tests) plus `test_reports.py`, a shared smoke test. Most follow the `execute(filters)` convention described in [Accounts reports](accounts-reports.md); a few have no Python module in the tree (`completed_work_orders`, `open_work_orders`, `work_orders_in_progress`, `issued_items_against_work_order`) and are defined by their JSON (and a test) only. The documents they read are described in [Manufacturing](manufacturing.md).

## Reports

| Group | Reports |
| --- | --- |
| Work orders | `work_order_summary`, `open_work_orders`, `completed_work_orders`, `work_orders_in_progress`, `work_order_stock_report`, `work_order_consumed_materials`, `issued_items_against_work_order` |
| Job cards and shop floor | `job_card_summary`, `downtime_analysis`, `bom_operations_time` |
| Planning | `production_planning_report` (`ProductionPlanReport`), `production_plan_summary`, `material_requirements_planning_report` (`MaterialRequirementsPlanningReport`), `exponential_smoothing_forecasting` (`ExponentialSmoothingForecast`, `ForecastingReport`), `production_analytics` |
| BOM analysis | `bom_explorer`, `bom_stock_analysis`, `bom_variance_report` |
| Quality and loss | `quality_inspection_summary`, `cost_of_poor_quality_report`, `process_loss_report` |

## Material Requirements Planning report

`MaterialRequirementsPlanningReport` (`erpnext/manufacturing/report/material_requirements_planning_report/material_requirements_planning_report.py:38`) is the most involved report in the module and also a planning tool: it can create Purchase Orders and Work Orders from its rows.

```mermaid
flowchart TD
    mps["Master Production Schedule items (get_mps_data)"] --> demand["Demand = planned qty + Sales Forecast qty"]
    fc["Sales Forecast items (update_sales_forecast_data)"] --> demand
    so["Open Sales Order demand not in the MPS (add_non_planned_orders)"] --> demand
    bom["Item default BOM, raw materials tree (get_raw_materials_data)"] --> rows["Detailed rows with indented raw materials"]
    demand --> rows
    rows --> net["update_required_qty: safety stock, free stock, Purchase Order supply, Work Order supply"]
    net --> lead["set_lead_time: release date = delivery date - lead time"]
    lead --> out["rows or bucket view, chart demand vs supply"]
    out --> mk["make_order: Purchase Orders per supplier and release date, Work Orders"]
```

- **Demand**: rows of `Master Production Schedule Item` (planned qty converted to stock UOM), optionally filtered by MPS, warehouse and date range, plus `Sales Forecast` quantities split across the matching MPS rows (`split_forecast_qty`) or added as new rows, plus *ad hoc* demand from open Sales Orders for the same items that exceeds what the MPS already plans for that item and date (`get_demand_beyond_mps`; Sales Orders listed on the MPS are skipped through `Production Plan Sales Order`).
- **Netting** (`update_required_qty`, line 572): each row gets `demand_parts` (dated demand slices), then `required_qty` is reduced by, in order, *safety stock* reservation (`add_safety_stock` filter), **free stock** (`get_free_stock` = Bin actual qty minus reserved stock, reserved for production, for subcontract and for production plan; stock reserved for Work Orders is subtracted only to the extent it is already inside `reserved_qty_for_production`, `get_stock_reserved_for_work_orders`), open Purchase Order supply and open Work Order supply, the latter two applied by delivery date so supply that arrives after the demand date does not cover it (`apply_dated_supply`, `cover_demand`).
- **Material type and lead time**: `get_type_of_material` is "Purchase" for a purchase item without BOM, otherwise "Manufacture". Lead time comes from `Item Lead Time` (manufacturing minutes per unit x quantity on a 24-hour day, or purchase time, plus buffer); `release_date = delivery_date - lead_time`. Raw materials of each manufactured item are listed beneath it, indented, from the BOM tree (`get_raw_materials`, `update_rm_details`), and rows can be filtered to Finished Goods or Raw Materials.
- **Views**: detailed rows, or a bucket view (`show_in_bucket_view`, `bucket_size`) with `convert_to_daily_bucket_data`; the chart plots demand against supply by date.
- **Ordering**: `make_order` (whitelisted) takes selected rows with `required_qty > 0`, groups Purchase rows by (default supplier, release date) into one Purchase Order each (`get_purchase_order_item` uses the larger of required and minimum order qty, the purchase UOM, and rounds up for whole-number UOMs) and creates one Work Order per Manufacture row; it throws if a row lacks a default BOM or default supplier, and requires create permission on Purchase Order. Both documents are inserted, not submitted, and carry the `mps` link.

## Exponential smoothing forecast

`ExponentialSmoothingForecast.forecast_future_data` (`exponential_smoothing_forecasting.py:22`) implements simple exponential smoothing by hand (no forecasting library): for each item-warehouse series, the first non-zero period seeds the forecast with the series' average of non-empty periods (`avg`), and every following forecast is `previous_forecast + smoothing_constant x (previous_actual - previous_forecast)`, where "actual" is the real quantity for past periods and the forecast itself for future periods. `ForecastingReport` buckets history from `from_date - no_of_years` using `get_period_list` and the chosen periodicity from Delivery Note, Sales Invoice, Sales Order or Quotation items dated *before* `from_date` (permitted documents only, optional item and warehouse filters), adds a Total row and a Demand versus Forecast line chart with past and future summary cards. Forecast periods are those starting on or after `from_date`.

## Work Order Summary and Production Planning

- `work_order_summary.py` lists Work Orders (`docstatus < 2`) by creation, planned or actual date range with filters on Sales Order, item, status and company; `age` is days since the actual or planned start for non-completed orders and an age filter keeps orders at least that old. Charts: donut by status, donut by age band (0-30, 30-60, 60-90, 90+) or stacked bars of pending versus completed quantity per period (using `stock_analytics.get_period`).
- `ProductionPlanReport` (`production_planning_report.py:18`) works from open Work Orders, Sales Orders (undelivered and with `stock_qty > produced_qty`) or Material Requests of type Manufacture (`based_on`): pending quantity is quantity minus the greater of produced, delivered (x conversion) and ordered quantity; raw materials come from Work Order Items (required minus the greater of transferred and consumed, plus returned) or from the BOM (exploded when `include_subassembly_raw_materials`), and are compared with Bin stock and Purchase Order details by warehouse.

## Shared helpers across modules

Manufacturing reports import time-bucketing and validation from other modules rather than defining their own:

- `erpnext.accounts.report.utils.validate_date_range` (work order summary, job card summary, production analytics, MRP report, forecasting).
- `erpnext.stock.report.stock_analytics.stock_analytics.get_period` and `get_period_date_ranges` (work order summary, job card summary, production analytics).
- `erpnext.accounts.report.financial_statements.get_period_list` (exponential smoothing forecast).
- `erpnext.stock.doctype.warehouse.warehouse.get_child_warehouses` (production planning, forecasting).
- `erpnext.manufacturing.doctype.sales_forecast.sales_forecast.get_forecast_period` and `erpnext.stock.get_item_details.get_conversion_factor` (MRP report).

Filter UIs sit in the sibling `.js` files; `erpnext/public/js/` has shared filter scripts for other report families, not for these. The remaining reports (`bom_*`, `job_card_summary`, `downtime_analysis`, quality and loss reports) were not read for this page.
