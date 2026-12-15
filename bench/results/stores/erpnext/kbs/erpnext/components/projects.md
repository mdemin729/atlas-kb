---
title: Projects (projects, tasks, timesheets, costing)
summary: Project, Task, Timesheet, Activity Cost and project templates, plus the new costing/overview server code (project/costing/*) that powers the Project form's Costing and Overview island tabs.
order: 130
sources:
  - erpnext/projects
---

# Projects (projects, tasks, timesheets, costing)

`erpnext/projects/` (about 100 files) is the delivery-tracking module. Its newest part is a server-side costing and overview engine consumed by Vue islands (see [Islands](islands.md)).

## Doctypes

| Doctype | Notes |
| --- | --- |
| `Project` | `Project(Document)` (`erpnext/projects/doctype/project/project.py:40`). Template copying, percent-complete methods, costing roll-ups, status emails, kanban board creation. |
| `Task` | `Task(NestedSet)` (`erpnext/projects/doctype/task/task.py:38`): hierarchical (`is_group`, `parent_task`), dependencies (`Task Depends On`, `Dependent Task`) with rescheduling, `CircularReferenceError`, `ParentIsGroupError`; `make_timesheet`, `set_multiple_status`, `add_multiple_tasks`, `get_children`, daily `set_tasks_as_overdue`. |
| `Timesheet` / `Timesheet Detail` | `Timesheet(Document)` (`erpnext/projects/doctype/timesheet/timesheet.py:28`): overlap and over-work errors (`OverlapError`, `OverWorkLoggedError`), exchange rate, costing and billing totals, `make_sales_invoice`, `get_activity_cost`. |
| `Activity Type` / `Activity Cost` | Billing and costing rates per employee/activity. |
| `Project Template` / `Project Template Task`, `Project Type`, `Task Type`, `Project Update`, `Project User`, `Projects Settings` | Templates, classification and update emails. |

Report folders: `daily_timesheet_summary`, `delayed_tasks_summary`, `project_summary`, `project_wise_stock_tracking`, `timesheet_billing_summary`. A `tasks` web form lives in `erpnext/projects/web_form/`; portal routes `/project`, `/tasks`, `/timesheets` come from `hooks.py`.

## Project behaviour

- `validate` (line 112): checks the template is not disabled, restricts access for project users, sends welcome emails, `update_costing`, `update_percent_complete`, validates date ranges.
- `after_insert` copies tasks from the template (`copy_from_template`), rescheduling around the holiday list (`update_if_holiday`, `reschedule_tasks_moved_by_holidays`), mapping dependencies and parent groups; it also links the originating Sales Order and updates sales amount.
- `update_percent_complete` supports `Manual`, `Task Completion` and further `percent_complete_method` options (see `project.py` from line 277); a Completed project with no tasks becomes 100% manual.
- Totals are refreshed by `update_costing_and_billing` (whitelisted) and by hooks on Sales Order, Sales Invoice, Purchase and Stock documents; `update_project_sales_billing` runs daily.
- Scheduler: `hourly_reminder`, `collect_project_status`, `project_status_update_reminder`, `send_project_status_email_to_users`, `update_project_sales_billing`. Project Update emails can be answered by email; `get_project_update_replies` collects replies for `collect_project_status`.

## Costing engine (`doctype/project/costing/`)

New code (copyright 2026) that computes figures on demand from booked documents rather than relying on stored totals:

| File | Role |
| --- | --- |
| `project_costing.py` | `get_project_costing` (GET) -> `ProjectCosting.build()`; sections `summary`, `monthly`, `billing`, `drivers`, `rate_gaps`, `reports`. Each section is built in a try/except; failures return `None` and set `errors[section] = 1` so the tab renders partially. `get_project_invoices` pages invoices. Uses `check_access` from `project_overview.py`. |
| `queries.py` | `ProjectCostQueries`, `MonthlyAmounts`, `CONSUMPTION_VOUCHER_TYPES`: SQL for timesheet, purchase, material and sales amounts. |
| `billing.py` | `ProjectBilling`: invoiced vs. billable amounts, invoice paging. |
| `drivers.py` | `CostDrivers`: breakdown of cost by driver and missing-rate detection (`rate_gaps`). |
| `accounts.py` | `get_project_accounts` (GET), `get_ledger_entries` (GET): P&L account view by fiscal year via `ProjectAccounts`. |
| `budgets.py` / `project_budgets.py` | Budget status per account and stage (`budget_control`, `account_status`, `monthly_budget_to_date`) and whitelisted `create_project_budget` (POST, creates and submits a `Budget`), `get_budget_defaults`, `get_budget_periods`, `get_project_budgets`. |

`project_overview.py` provides `get_project_overview` (whitelisted) for the Overview tab: `ProjectOverview(project).build()` with sections `summary`, `milestone`, `stats`, `delivery`, `needs_attention`, `loose_ends`, `planned_vs_completed`, `tasks_by_status`, `workload`, `tasks_by_delivery`, `completed_by_assignee`, `unbilled`, `profitability`. Helpers are `project_overview_breakdown.py` (`TaskBreakdown`), `project_overview_progress.py` (`PlannedVsCompleted`) and `project_overview_unbilled.py` (`get_unbilled_time`). Fields the user may not read are nulled using `get_permitted_fields`; margin fields are hidden accordingly.

Both tabs are declared in `erpnext/projects/doctype/project/project.json` as fields with `options` `erpnext.project_overview` (line 96) and `erpnext.project_costing` (line 509), which the form mounts as islands.

## Integration points

- Sales Order -> `make_project` (`erpnext/selling/doctype/sales_order/sales_order.py`); Sales Order and Sales Invoice call `update_project` / `update_sales_amount`.
- Timesheet -> Sales Invoice (`make_sales_invoice`); Sales Invoice `update_time_sheet` marks billed logs.
- `Project Update` and several time-related doctypes use `linked_company_permission` hooks (`erpnext/hooks.py`).
- Purchase and consumption costs flow from Purchase Invoice / Stock Entry through `update_purchase_cost` and `update_consumed_material_cost_for_vouchers`.
