---
title: Selling reports
summary: Selling reports - Analytics class behind sales analytics, sales order analysis, trends, shared target-variance module, commissions, customers, pending items for purchase request.
order: 100
sources:
  - erpnext/selling/report
---

# Selling reports

`erpnext/selling/report/` contains 24 script-report folders (about 95 source files with JS filters, JSON definitions and tests). They use the `execute(filters)` convention described in [Accounts reports](accounts-reports.md). Several read through `frappe.qb.get_query(..., ignore_permissions=False)` so User Permissions apply to the underlying documents.

## Reports

| Group | Reports |
| --- | --- |
| Sales analysis | `sales_analytics` (`Analytics` class, `erpnext/selling/report/sales_analytics/sales_analytics.py:55`), `sales_order_analysis`, `sales_order_trends`, `quotation_trends`, `item_wise_sales_history`, `territory_wise_sales`, `payment_terms_status_for_sales_order`, `lost_quotations` |
| Customers | `customer_acquisition_and_loyalty`, `customer_credit_balance`, `customer_wise_item_price`, `customers_without_any_sales_transactions`, `inactive_customers`, `address_and_contacts` |
| Commission and targets | `sales_person_commission_summary`, `sales_partner_commission_summary`, `sales_partner_transaction_summary`, `sales_person_wise_transaction_summary`, `sales_person_target_variance_based_on_item_group`, `sales_partner_target_variance_based_on_item_group`, `territory_target_variance_based_on_item_group` |
| Fulfilment | `pending_so_items_for_purchase_request`, `available_stock_for_packing_items` |

## Sales Analytics

`Analytics` is a period-bucketed pivot of submitted documents by an entity, parameterised by `doc_type`, `tree_type` and `value_quantity` filters.

- `doc_type` is Quotation, Sales Order, Delivery Note, Sales Invoice, "Sales Invoice (due)" (buckets by `due_date` instead of `posting_date`), Payment Entry or Purchase documents; the date field is `transaction_date` for Quotation, Sales Order and Purchase Order, `due_date` for Sales Invoice (due), `posting_date` otherwise. Invoices and Payment Entries exclude `is_opening` rows. Value is `base_net_total`; Quantity is the item `stock_qty`; Payment Entry supports Value only.
- `tree_type` selects the entity: Customer, Supplier, Item, Customer Group, Supplier Group, Territory, Item Group, Order Type or Project; each has its own fetch method (`get_sales_transactions_based_on_*`) and unsupported combinations return no rows (for example Payment Entry by Item, Order Type for anything but Quotation and Sales Order, Project for Quotation). Group trees roll children into parents (`get_rows_by_group`); total rows are skipped for group-type trees.
- Periods come from `get_period_date_ranges` (weekly, monthly, quarterly, yearly by fiscal year); `get_period` labels a posting date.
- **"All" mode**: when `doc_type == "All"` the report forces Customer / Value / total curve and runs `Analytics` once per document type (Quotation, Sales Order, Delivery Note, Sales Invoice, Sales Invoice (due), Payment Entry), concatenating the rows (with a heading row each) and chart datasets (`append_report`) so one chart shows the whole order-to-cash funnel.
- With `show_aggregate_value_from_subsidiary_companies` and a group company, the company filter expands to all descendant companies in the Company tree.
- Date validation uses `erpnext.accounts.report.utils.validate_date_range`.

## Sales Order Analysis

`sales_order_analysis.py` selects submitted, non-Stopped, non-On-Hold Sales Orders the user may read (`get_permitted_sales_orders`), joins each Sales Order Item to its submitted invoice rows and computes per line: `delay_days` against today (using the app's date, not the database's), `delay` (zero for Completed, To Bill and Closed orders), `pending_qty` and `pending_amount` (zero for Closed orders), billed quantity excluding credit notes that do not reduce the order's billed amount (`update_billed_amount_in_sales_order`), and delivered and billed amounts in company currency. Filters allow grouping by Sales Order or by Item but not both; `get_so_elapsed_time` adds elapsed-time figures per order.

## Target variance reports

The three `*_target_variance_based_on_item_group` reports are thin wrappers (`execute` returns `get_data_column(filters, "Sales Person" | "Sales Partner" | "Territory")`) around the shared module `erpnext/selling/report/sales_partner_target_variance_based_on_item_group/item_group_wise_sales_target_variance.py`, which lives inside the sales-partner report folder and is imported by the other two.

- Targets are `Target Detail` rows (parent = the person, partner or territory, optionally an item group, with `target_qty` or `target_amount` and a `distribution_id`; see [Setup](setup.md)). The yearly target is spread over the report's periods by the Monthly Distribution percentages (`get_periodwise_distribution_data`), periods come from `get_period_list` for the chosen fiscal year.
- Achieved amounts come from submitted Sales Orders or Delivery Notes / invoices (`filters.doctype`) within the fiscal year. For Sales Person the value is split by each document's Sales Team `allocated_percentage`. For Sales Person and Territory, a node's target also counts everything booked against its descendants in the tree (`get_sales_user_map` uses `lft`/`rgt`), and an item-group target counts sales of the group's leaf children (`get_item_group_parent_child_map`).
- Output per row: target, achieved and variance for every period plus totals.

## Pending Sales Order items for purchase request

`pending_so_items_for_purchase_request.py` lists, per Sales Order line (or per packed component when the order stored packed rows), the quantity that is neither delivered nor already requested in a Material Request. Requests are matched to lines by `sales_order_item`, then `packed_item`; requests carrying only a Sales Order and item code (for example from a duplicated Material Request) are pooled per (order, item) and allocated across the group's lines, packed rows first (`allocate_requests`). A line with a bundle is detected by stored packed rows, so it stays correct if the Product Bundle is later disabled. Orders Closed, Completed or Cancelled are excluded.

## Notes

- Trend reports (`sales_order_trends`, `quotation_trends`) are built on `get_columns` and `get_data` from `erpnext/controllers/trends.py` and use the client filter helper `erpnext/public/js/sales_trends_filters.js` (see [Public client code](public-client.md)); the purchase-side counterpart is `purchase_trends_filters.js`.
- Reports that cross to other modules: `pending_so_items_for_purchase_request` (feeds [Buying](buying.md)), `available_stock_for_packing_items` (reads [Stock](stock.md) bins), `payment_terms_status_for_sales_order` (reads payment schedules from [Accounts](accounts.md)). The code of the remaining reports in this folder was not read for this page.
