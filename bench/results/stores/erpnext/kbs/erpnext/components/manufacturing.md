---
title: Manufacturing (BOM, Work Order, Job Card, planning)
summary: Manufacturing - BOM costing and level-wise bulk updates, BOM Creator revisions, Work Order status, Job Card scheduling, Production Plan, MPS, Workstation, BOM browser page.
order: 70
sources:
  - erpnext/manufacturing/doctype
  - erpnext/manufacturing/page
  - erpnext/manufacturing/notification
---

# Manufacturing (BOM, Work Order, Job Card, planning)

`erpnext/manufacturing/doctype/` has 48 doctype folders (about 180 files). Reports are in [Manufacturing reports](manufacturing-reports.md); the Vue islands used by the BOM browser are in [Islands](islands.md). Finished goods and consumption are posted by Stock Entries in [Stock](stock.md); subcontracted work is in [Subcontracting](subcontracting.md).

## Doctype groups

| Group | Doctypes |
| --- | --- |
| Product structure | `BOM` (+ `BOM Item`, `BOM Operation`, `BOM Explosion Item`, `BOM Secondary Item`, website items), `BOM Creator` (+ item, material, operation), `Routing`, `Operation`, `Sub Operation` |
| BOM maintenance | `BOM Update Tool`, `BOM Update Log`, `BOM Update Batch` |
| Execution | `Work Order` (+ item, operation, additional item), `Job Card` (+ time log, operation, item, scheduled time, secondary item), `Downtime Entry` |
| Planning | `Production Plan` (+ item, sales order, sub-assembly item, material request reference rows), `Master Production Schedule`, `Sales Forecast`, `Material Request Plan Item`, `Blanket Order` |
| Capacity | `Workstation`, `Workstation Type`, `Workstation Cost`, `Workstation Operating Component(+Account)`, `Workstation Working Hour`, `Plant Floor` |
| Settings | `Manufacturing Settings` |

Pages in `erpnext/manufacturing/page/`: `bom_browser` (Python API plus a Frappe UI island), `bom_comparison_tool` and `visual_plant_floor` (desk JS only; the plant floor client code is `erpnext/public/js/plant_floor_visual/visual_plant.js`). `erpnext/manufacturing/notification/material_request_receipt_notification/` holds a notification definition whose Python stub (`get_context`) does nothing.

```mermaid
flowchart LR
    so["Sales Order"] --> pp["Production Plan"]
    sf["Sales Forecast"] --> mps["Master Production Schedule"]
    pp -->|"make_work_order"| wo["Work Order"]
    pp -->|"make_material_request"| mr["Material Request"]
    pp -->|"subcontract rows"| po["Purchase Order"]
    wo -->|"on_submit create_job_card"| jc["Job Card (one per operation and batch)"]
    wo -->|"Material Transfer for Manufacture"| se1["Stock Entry"]
    jc -->|"time logs, completed qty"| wo
    wo -->|"Manufacture"| se2["Stock Entry"]
    bom["BOM"] --> wo
    bom --> pp
```

## BOM

`BOM(WebsiteGenerator)` (`erpnext/manufacturing/doctype/bom/bom.py:109`). `validate` (line 284) is a long fixed sequence: clear operations/inspection when disabled, validate main item and currency, set conversion rates, fetch material details, `validate_materials`, routing and operations, `update_stock_qty`, `calculate_cost`, `update_exploded_items(save=False)`, `update_cost(update_parent=False)`, process loss, UOMs, semi-finished goods, secondary items and `validate_total_cost_allocation` (finished good plus secondary item cost allocation must total 100%).

- **Costing**: `calculate_cost` (line 1156) = operating cost + raw material cost - secondary items cost. Operating cost comes from `BOM Operation` rows (`hour_rate x time_in_mins / 60`, with `Workstation` or `Workstation Type` rates; costed per batch when `batch_size` applies) or, without operations, `quantity x operating_cost_per_bom_quantity` when `fg_based_operating_cost` is set. `update_stale_hour_rate` keeps the company-currency hour rate coherent when the workstation or conversion rate changed through the API. `_update_cost` can propagate upward: `update_parent_boms` re-costs every submitted parent BOM that uses this one.
- **Explosion**: `update_exploded_items` flattens sub-assemblies into `BOM Explosion Item` rows (`get_child_exploded_items`); `BOMTree` (line 31) is an in-memory tree used for traversal; `check_recursion` (on `on_update`) raises `BOMRecursionError`.
- **Default BOM**: `manage_default_bom` (line 793) makes this BOM the item's default when flagged, or automatically when it is the only submitted default candidate, and `_unset_default_bom` promotes the newest other active BOM when the default is cancelled. `on_submit` / `on_cancel` also update the originating BOM Creator status.
- **Operating cost into Stock Entries**: module functions `add_operations_cost`, `add_operating_cost_component_wise`, `add_non_stock_items_cost` and the corrective-cost helpers (`_corrective_cost_enabled`, `_utilised_corrective_cost`) add `additional_costs` rows to the Manufacture Stock Entry, from the Work Order operations or the Job Card, scaled by `fg_completed_qty`. `add_additional_cost` (`bom.py:2019`) is the entry that calls `add_non_stock_items_cost` and `add_operations_cost`; the callers of `add_additional_cost` itself were not traced.
- `get_bom_diff` / `diff_table_field` back the BOM comparison tool, `make_variant_bom` creates BOMs for item variants, and BOMs are website generators (`website_generators = ["BOM", "Sales Partner"]` in `hooks.py`).

### Bulk BOM updates

`BOM Update Log` (`erpnext/manufacturing/doctype/bom_update_log/bom_update_log.py`) has two modes.

- **Replace BOM**: `validate` requires both BOMs, different, for the same item, the new one submitted and active, same company and currency, and refuses when the current BOM is an operation BOM of a semi-finished-goods-tracking parent. `on_submit` enqueues `run_replace_bom_job` (timeout 40000), which sets `In Progress`, auto-commits on many writes, and runs `replace_bom`.
- **Update Cost**: `validate_bom_cost_update_in_progress` allows only one queued or in-progress log younger than a day. `process_boms_cost_level_wise` starts from leaf BOMs (`get_leaf_boms`), stores `current_level`, and `queue_bom_cost_jobs` slices each level into batches of 7,000 BOMs (the code comment still says 20k), each recorded as a `BOM Update Batch` row and run on the `long` queue by `update_cost_in_level`. `resume_bom_cost_update_jobs` (cron `0/15 * * * *` in `hooks.py`; its docstring says every 5 minutes) checks whether all batches of the current level are done, computes the next level's parent BOMs from `processed_boms`, and either continues or marks the log `Completed` and deletes the batch rows. `auto_update_latest_price_in_all_boms` (`bom_update_tool`, daily) is the scheduled entry.

### BOM Creator

`BOMCreator` (`erpnext/manufacturing/doctype/bom_creator/bom_creator.py:36`) is a *design* document with revisions rather than a BOM wizard. A STEP (`.step`/`.stp`) or CSV design file is parsed by `read_design_file` into parts (`import_design_file`, `append_cad_parts`); CAD-derived parts become immutable after submit (`validate_cad_parts_unchanged`), manual parts can be added (`append_manual_parts`). Part paths and quantities are derived from the tree (`get_part_paths`, `get_part_quantities`), diffed against the previous revision (`set_revision_changes`, `make_new_revision` copies the doc with `revision + 1` and `previous_revision`), and costed by `MaterialCost`. Items are matched or created (`ItemMatcher`, `create_items`, `make_item`). Depending on `track_semi_finished_goods`, `get_bom_plan` returns an `OperationPlan` or a `PartTreePlan` that decides which BOMs to make; `enqueue_create_boms` queues `create_boms` on the `short` queue (deduplicated job id `bom_creator_create_boms::<name>`), moving status Submitted -> In Progress -> Submitted / Failed (with `error_log`), and `get_status` yields `Completed` when all BOMs exist and `Superseded` when a later submitted revision exists. Its client UI is `BOMCreatorView`/`DesignView` in `erpnext/public/js/bom_creator/` ([Public client code](public-client.md)). Note that `bom_creator.get_bom_tree` (returns nested rows, optionally expanding sub-assemblies, with a `visited` guard) is a different function from the BOM browser's.

## Work Order

`WorkOrder(Document)` (`erpnext/manufacturing/doctype/work_order/work_order.py:99`, ~4,700 lines).

- **validate** (line 311): production item and BOM (`validate_production_bom`), Sales Order link, default and operation warehouses, operating cost, qty and transfer rules, operation sequence, then required items. With Manufacturing Settings `allow_editing_of_items_and_quantities_in_work_order` and existing rows it keeps user-edited items (`set_details_for_edited_items`); otherwise `set_required_items` rebuilds them from the BOM.
- **Status** (`get_status`, line 901): `Draft`, `Cancelled`, or for submitted orders `Not Started` -> `In Process` once material was transferred or consumed (or any operation is not `Pending`) -> `Completed` when `produced_qty + process_loss_qty >= target_qty`. With `reserve_stock`, a not-started order becomes `Stock Partially Reserved` / `Stock Reserved`. `Stopped` and `Closed` are set explicitly (`stop_unstop`, `close_work_order`; closing is refused while a Job Card is Work In Progress) and survive recomputation; `refresh_status` re-checks under a row lock.
- **Submit** (`before_submit` line 1247, `on_submit` line 1252): validates the order against the Production Plan's remaining quantity (`ProductionPlanWorkOrderQuantities`, in `erpnext/manufacturing/doctype/production_plan/work_order_quantities.py`), creates serial/batch numbers for the finished good, updates Sales Order work-order qty, Bin ordered/planned/reserved-for-production qty and Material Request completed qty, creates Job Cards (`create_job_card`), and reserves stock if enabled. Cancel and close run `on_close_or_cancel`, which reverses those updates and discards draft Job Cards.
- **Job Card creation and scheduling** (`create_job_card`, line 1536): for each operation, the qty is split into batch-sized cards (`split_qty_based_on_batch_size`); start times chain from `planned_start_date` (same `sequence_id` operations run in parallel and share a start; the next sequence starts after the latest end plus the minutes between operations); with capacity planning on, each card is scheduled on the workstation timetable and the order fails with `CapacityError` if no slot is found within the "Capacity Planning For (Days)" setting. `planned_end_date` is the latest operation end.
- **Materials**: `update_transferred_qty_for_required_items`, `update_consumed_qty_for_required_items`, `update_returned_qty` recompute per-item transferred/consumed/returned quantities from submitted Stock Entries; reservations for work in progress and finished goods are managed through `Stock Reservation Entry` helpers (`reserve_stock_for_work_order`, `set_reserved_qty_for_wip_and_fg`). Whitelisted creators: `make_work_order`, `make_stock_entry`, `make_job_card`, `make_material_request`, `create_pick_list`, `make_stock_return_entry`.
- Subcontracting inward orders (`subcontracting_inward_order`) are handled by dedicated validation and reservation release/restore functions at the end of the file.

## Job Card and Workstation

`JobCard` (`erpnext/manufacturing/doctype/job_card/job_card.py:66`, ~2,800 lines) records time logs per operation on a workstation.

- `validate` (line 174): time-log validation, status, operation ids, required items, hour rate (the Work Order operation's rate if the workstation matches, else the Workstation's), `validate_sequence_id` (an operation cannot start or be submitted before its predecessors have produced input), sub-operations, on-hold checks, pending-qty checks. Overlap checks use `OverlapError` (workstation capacity and employee clashes, `get_overlap_for`); `OperationSequenceError`, `JobCardCancelError` and `JobCardOverTransferError` guard sequence, cancellation after manufacture and over-transfer.
- **Scheduling** (`schedule_time_logs`, line 770): walks the workstation's working hours (`Workstation Working Hour`), skips holidays, moves past overlaps, and splits a card across slots unless `Manufacturing Settings.allow_overtime` or no working hours are defined.
- `on_submit` (line 1083): inspection, transfer-qty and job-card validation, later-operation check, then `update_work_order`, which copies completed qty, process loss, pending qty, actual time and start/end into the Work Order operation row, recomputes operating cost and status; corrective job cards add `corrective_operation_cost` to the Work Order instead.
- Semi-finished goods (`track_semi_finished_goods`): finished-good quantity per operation is taken from submitted cards (`get_semi_fg_completed_qty`), and `make_stock_entry_for_semi_fg_item` posts them.
- Whitelisted creators: `make_stock_entry`, `make_material_request`, `make_subcontracting_po`, `make_corrective_job_card`, `make_stock_return_entry`, `make_time_log`.
- `Workstation` (`erpnext/manufacturing/doctype/workstation/workstation.py:39`) holds hour rate (optionally from its `Workstation Type` and operating components), working hours, holiday list (`validate_workstation_holiday`), status, and `start_job` / `complete_job` / `update_job_card` used by the plant-floor UI; `get_workstations` picks a free workstation for a type.

## Production Plan, MPS and forecasting

- `ProductionPlan` (`production_plan.py:53`) pulls open Sales Orders / Material Requests (`get_open_sales_orders`, `get_so_items`, `get_mr_items`), explodes BOMs (`get_exploded_items`, `get_subitems`), proposes sub-assemblies (`get_sub_assembly_items`, with `type_of_manufacturing` In House, Subcontract or Material Request) and raw-material requests (`get_items_for_material_requests`: minimum order qty, whole-UOM rounding, surplus allocation across orders, transfers from other warehouses). `make_work_order` (line 1028) creates Work Orders for finished goods and for In-House sub-assemblies using only *pending* quantities (`ProductionPlanWorkOrderQuantities`), skips Material Request rows, and builds Purchase Orders for Subcontract rows. `on_submit` updates Bin planned qty, Sales Order `production_plan_qty` and reservations; `validate_sales_order_planned_qty` and the bundle-component helpers stop planning more than the order quantity (`throw_sales_order_qty_exceeded`). `download_raw_materials` is the whitelisted export; `get_reserved_qty_for_production_plan` feeds `Bin.reserved_qty_for_production_plan`.
- `MasterProductionSchedule` (`master_production_schedule.py:20`) loads *actual demand* from Sales Orders and Material Requests in a date range (`get_actual_demand`), attaches each item's default BOM and a cumulative lead time computed by walking the BOM tree (`load_lead_times`, `get_cumulative_lead_time`, `get_days_needed` using shifts and daily capacity), and validates BOMs and that a Sales Forecast is used by only one schedule (row lock).
- `SalesForecast` (`sales_forecast.py:11`) does not compute a forecast: `generate_demand` creates placeholder rows with `demand_qty = 1.0` for each selected item over `demand_number` weekly or monthly periods, to be edited by hand. `create_mps` maps a submitted `Planned` forecast into a Master Production Schedule with actual demand only; the "View MRP" report applies the forecast (`get_forecast_period` is imported by the MRP report, see [Manufacturing reports](manufacturing-reports.md)).
- `BlanketOrder` (`blanket_order.py:38`) fixes quantities and rates with a customer or supplier for a date range; `validate_against_blanket_order` and `update_ordered_qty` keep Sales and Purchase Orders within it, and `make_order` creates the order.
- `PlantFloor` links a warehouse to a visual floor; `make_stock_entry` creates stock entries from the floor view and `get_stock_summary` / `get_stock_details` feed it. `DowntimeEntry` records workstation downtime and rejects overlaps.

The usual flow is Sales Order -> Production Plan (or direct `make_work_order`) -> Work Order -> Material Transfer for Manufacture Stock Entry -> Job Cards -> Manufacture Stock Entry. The Manufacture Stock Entry is created in [Stock](stock.md) and is where finished goods enter the ledger.

## BOM browser page

`erpnext/manufacturing/page/bom_browser/bom_browser.json` is a `Page` of type `Frappe UI` with `"island": "erpnext.bom_browser"`, mounting the Vue bundle built from `islands/src/bom_browser/` (roles System Manager, Manufacturing User, Manufacturing Manager). The data endpoint is `erpnext.manufacturing.page.bom_browser.bom_browser.get_bom_tree` (GET, called by `islands/src/bom_browser/api.js`). Its `BOMTree` class (distinct from the one in `bom.py`) loads the whole tree with one BOM query and one BOM Item query per level using `get_list`, so a sub-BOM the user cannot read stays a closed node; it adds per-row stock from `Bin` (summed over leaf warehouses of the BOM's company, subject to User Permissions, and omitted when the user cannot read Bin), and operations per BOM.

## Related hooks

`doc_events` for `Stock Entry` touch Material Request quantities; `calendars` includes `Work Order`; `global_search_doctypes` lists Work Order and BOM; `scheduler_events` run `resume_bom_cost_update_jobs` (cron every 15 minutes) and `auto_update_latest_price_in_all_boms` (daily).
