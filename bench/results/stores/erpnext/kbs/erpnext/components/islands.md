---
title: Islands (Vue micro-frontends in the desk)
summary: The islands/ Vue 3 + Vite project that builds three mountable widgets - BOM browser, Project Overview, Project Costing - and how Frappe forms/pages mount them and feed them data.
order: 200
sources:
  - islands
  - erpnext/projects/doctype/project
  - erpnext/manufacturing/page/bom_browser
---

# Islands (Vue micro-frontends in the desk)

`islands/` (about 48 source files) is a small Vue 3 project whose output are *islands*: self-contained widgets that the Frappe desk mounts into a field or page. It is separate from the React [Banking app](banking-app.md) and from the classic desk JS in [Public client code](public-client.md).

## Build

`islands/package.json` (`erpnext-islands`, private): Vue 3.5, `vue-router`, `frappe-ui` 1.1.0, Tailwind 3, Vite 8, `@vitejs/plugin-vue`, TypeScript. It depends on `@framework/ui` as `link:../../frappe/ui` - a sibling checkout of the Frappe framework's UI package, which is not in this repository - and applies patches from `node_modules/@framework/ui/patches` via `patch-package` on `postinstall`. Scripts: `yarn build` -> `node build.js --production`; `yarn dev` -> `node build.js --watch`.

`islands/build.js` calls `buildIslands` from `@framework/ui/vite/island` with `app: "erpnext"` and three entries:

| Island name | Entry |
| --- | --- |
| `erpnext.bom_browser` | `islands/src/bom_browser/index.js` |
| `erpnext.project_costing` | `islands/src/project_costing/index.js` |
| `erpnext.project_overview` | `islands/src/project_overview/index.js` |

Each `index.js` exports `mount(el, context)` that delegates to `mountVueIsland(el, { ...context, component })` from `@framework/ui/island`.

## How Frappe mounts them

The doctype/page JSON names the island: `erpnext/manufacturing/page/bom_browser/bom_browser.json` has `"island": "erpnext.bom_browser"`, and `erpnext/projects/doctype/project/project.json` has fields whose `options` are `erpnext.project_overview` (line 96) and `erpnext.project_costing` (line 509). The framework's island support (outside this repo) loads the matching bundle and calls `mount`. Islands receive the project name and `modified` timestamp as the form changes; communication back to the form happens through DOM `CustomEvent`s that bubble and are `composed` (see `islands/src/project_overview/host.js`).

## Islands

### BOM browser (`islands/src/bom_browser/`)

`BomBrowser.vue`, `BomView.vue` and components `BomTree`, `ExplodedTable`, `NodeDetail`, `OperationsTable`, `QtyCell`, `StockCell`; `tree.js` and `format.js` helpers. `api.js` calls `GET /api/v2/method/erpnext.manufacturing.page.bom_browser.bom_browser.get_bom_tree` (`useBomTree`, via frappe-ui `useCall` with `refetch: true`). Server side: [Manufacturing](manufacturing.md).

### Project Overview (`islands/src/project_overview/`)

`ProjectOverview.vue` with cards: `StatCards`, `AttentionList`, `ProgressChart`, `TaskDonut`, `PeopleCard`, `ProfitabilityCard`, `OverviewHeader`, `AssigneeStack`, `EmptyState`, `InfoTip`. `host.js` defines the action contract with the form: `createActions(element, host, project)` dispatches bubbling, composed `CustomEvent`s named `overview-open-list`, `overview-open-tab`, `overview-new-task`, and uses `host.navigate("Form/Task/<name>")` / `frappe.utils.get_form_link`. `OPEN_TASK_STATUS` is `["not in", ["Completed","Cancelled","Template"]]`. Data comes from `erpnext.projects.doctype.project.project_overview.get_project_overview`; see [Projects](projects.md) for the section list and the per-section error isolation (`errors` map).

### Project Costing (`islands/src/project_costing/`)

`ProjectCosting.vue` with components `KpiCards`, `CostBreakdown`, `CostDrivers`, `CostTrend`, `BudgetChart`, `BillingCard`, `EstimateCard`, `MonthlyTable`, `AccountsView`, `AccountTable`, `LedgerEntries`, `FigureRows`; helpers `kpis.js`, `costing.js`, `accounts.js`, `access.js`, `format.js`. `useProjectCosting.js` GETs `/api/v2/method/erpnext.projects.doctype.project.costing.project_costing.get_project_costing` and `.../costing.accounts.get_project_accounts`. `useOnScreenCall` (an `IntersectionObserver`) reloads when the widget scrolls into view, the project name or `modified` changes, or `active` flips, using a `project|modified|shown` key to avoid duplicate loads; the comments explain that Timesheets, invoices and Budgets change on other forms without touching the Project's `modified`, so returning to the tab is what refreshes. Calls use GET deliberately because desk keeps its CSRF token where frappe-ui does not read it and reads need none. `project.js` in the Project doctype folder handles dialogs that the island requests via events ("the Costing tab asks for these dialogs with events").

## Conventions

- All islands call the v2 REST path `/api/v2/method/<dotted.path>`, whereas the React banking app uses frappe-react-sdk.
- The costing methods are whitelisted with `methods=["GET"]` (`get_project_costing`, `get_project_accounts`), and both the costing and overview methods check Project read permission through `check_access` before computing.
- Number/colour/format helpers are per-island (`format.js`, `colors.js`); there is no shared package inside `islands/`.
