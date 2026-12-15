---
title: Architecture
summary: C4-style view of ERPNext - a Frappe app of domain modules on shared controllers, plus a React banking SPA and Vue islands - with design decisions, directory mapping and a full coverage table.
order: 10
sources:
  - erpnext/hooks.py
  - erpnext/__init__.py
  - pyproject.toml
  - erpnext/controllers
  - erpnext/accounts/doctype
  - erpnext/stock/doctype
  - erpnext/accounts/report
  - erpnext/stock/report
  - erpnext/manufacturing/doctype
  - erpnext/setup
  - banking
  - erpnext/crm
  - erpnext/buying
  - erpnext/patches/v16_0
  - erpnext/projects
  - erpnext/assets
  - erpnext/patches/v13_0
  - erpnext/selling/report
  - erpnext/patches/v15_0
  - erpnext/manufacturing/report
  - erpnext/selling/doctype
  - erpnext/public
  - erpnext/patches/v14_0
  - erpnext/patches/v12_0
  - erpnext/regional
  - erpnext/support
  - erpnext/quality_management
  - erpnext/subcontracting
  - islands
  - erpnext/patches/v11_0
  - erpnext/accounts/print_format
---

# Architecture

## 1. Context

ERPNext (`erpnext` v16.63.0, GPL-3.0) is an open-source ERP delivered as a **Frappe app**. It has no process of its own: it is installed into a Frappe *bench* and a *site*, and the framework supplies the web server, ORM, REST API, permissions, desk UI, scheduler, background workers, i18n and printing. ERPNext contributes doctypes (schema + controller), hooks, reports, pages, patches and front-end assets.

```mermaid
flowchart TD
    users["Business users (desk UI)"]
    portal["Portal users (customers, suppliers)"]
    guests["Public visitors (appointments, support)"]
    subgraph bench["Frappe bench / site"]
        frappe["Frappe framework (web, ORM, scheduler, workers)"]
        erpnext["ERPNext app (this repository)"]
    end
    db[("MariaDB or PostgreSQL")]
    redis[("Redis (cache and queues)")]
    duck[("DuckDB replica (optional, reports)")]
    fx["Exchange-rate APIs (frankfurter.dev, exchangerate.host)"]
    plaid["Plaid API"]
    yt["YouTube Data API"]
    users --> frappe
    portal --> frappe
    guests --> frappe
    frappe --- erpnext
    frappe --> db
    frappe --> redis
    erpnext -.-> duck
    erpnext --> fx
    erpnext --> plaid
    erpnext --> yt
```

Other Frappe apps installed on the same site can extend ERPNext through hooks such as `regional_overrides`, `get_matching_queries` and `financial_report_template_methods`; ERPNext itself references a few core-Frappe functions (`frappe.contacts...update_contact`, `frappe.www.contact.send_message`). Details: [Interfaces](interfaces.md).

## 2. Containers and modules

There are three deployable build artefacts, all served by the same Frappe site, and one large Python package.

```mermaid
flowchart TD
    subgraph py["erpnext Python package (server)"]
        ctl["controllers: Accounts, Stock, Buying, Selling, Subcontracting"]
        acc["accounts"]
        stk["stock"]
        mfg["manufacturing + subcontracting"]
        sell["selling + buying + crm"]
        prj["projects"]
        ast["assets"]
        sup["support + quality_management + maintenance"]
        stp["setup + startup + patches"]
        reg["regional"]
        misc["integrations, telephony, portal, utilities, www, templates"]
    end
    subgraph fe["Front-end artefacts"]
        pub["erpnext/public JS and SCSS bundles (desk)"]
        bank["banking/ React SPA"]
        isl["islands/ Vue widgets"]
    end
    sell --> ctl
    acc --> ctl
    stk --> ctl
    mfg --> ctl
    ast --> ctl
    sell --> stk
    mfg --> stk
    stk --> acc
    ast --> acc
    prj --> acc
    reg -.->|"allow_regional overrides"| ctl
    stp --> reg
    pub -->|"form calls"| ctl
    bank -->|"/api/method"| acc
    isl -->|"/api/v2/method"| prj
    isl -->|"get_bom_tree"| mfg
```

| Container / group | Role | Page |
| --- | --- | --- |
| Shared controllers | Class hierarchy on which all vouchers sit | [Controllers](components/controllers.md) |
| Accounts | GL, payment ledger, invoices, payments, banking backend | [Accounts](components/accounts.md), [Accounts reports](components/accounts-reports.md) |
| Stock | Inventory ledger, valuation, receipts/deliveries | [Stock](components/stock.md), [Stock reports](components/stock-reports.md) |
| Manufacturing + Subcontracting | BOM, Work Order, planning, outward/inward subcontracting | [Manufacturing](components/manufacturing.md), [Manufacturing reports](components/manufacturing-reports.md), [Subcontracting](components/subcontracting.md) |
| Selling, Buying, CRM | Order-to-cash and procure-to-pay documents, leads | [Selling](components/selling.md), [Selling reports](components/selling-reports.md), [Buying](components/buying.md), [CRM](components/crm.md) |
| Projects | Projects, tasks, timesheets, costing engine | [Projects](components/projects.md) |
| Assets | Fixed assets and depreciation | [Assets](components/assets.md) |
| Support, Quality | Issues/SLA, quality management | [Support](components/support.md), [Quality Management](components/quality-management.md) |
| Setup, Patches, Regional | Install, wizard, masters, migrations, localisation | [Setup](components/setup.md), [Patches](components/patches.md), [Regional](components/regional.md) |
| Desk bundles | JS/SCSS loaded into the Frappe desk | [Public client code](components/public-client.md) |
| Banking SPA | React app at `/banking` | [Banking app](components/banking-app.md) |
| Islands | Vue widgets for Project and BOM views | [Islands](components/islands.md) |
| Small modules | Integrations, telephony, portal, utilities, EDI, maintenance, tests | [Platform modules](components/platform-modules.md) |

## 3. Key design decisions

1. **Metadata-driven modules.** Each business object is a doctype folder whose JSON is the schema; Python adds behaviour. This is why the file counts in the large modules are dominated by `doctype/`.
2. **Deep controller inheritance, not services.** `TransactionBase -> AccountsController -> StockController -> {SellingController, SubcontractingController -> BuyingController}` centralises totals, taxes, ledger posting and status roll-ups so the many voucher doctypes stay small ([Controllers](components/controllers.md)). The cost is very large base files (`accounts_controller.py` > 5,000 lines) and implicit ordering requirements in `on_submit`.
3. **Single write path to ledgers.** GL rows only via `erpnext/accounts/general_ledger.py`; stock rows only via `erpnext/stock/stock_ledger.py`; corrections happen by cancel/repost (`Repost Item Valuation`, `Repost Accounting Ledger`), not by editing rows.
4. **Hooks as the integration spine.** `erpnext/hooks.py` registers doc events (including wildcard validate for SLA, company restriction and deletion guard), permissions, scheduler jobs, portal routes, boot data and regional overrides.
5. **Country logic behind a seam.** `allow_regional` + `regional_overrides` + per-country `setup.py` keeps localisation out of core flows ([Regional](components/regional.md)).
6. **Background work via scheduler queues.** Heavy jobs (BOM cost update, stock reposting, depreciation, subscriptions, ledger checks) are cron or `*_maintenance`/`*_long` jobs and are resumable.
7. **Three front-end generations coexist.** Classic desk JS (form controllers mirroring server controllers), a React SPA for bank reconciliation, and Vue "islands" for newer project/BOM views; the last two call whitelisted server methods directly and share no code with each other.
8. **Compatibility by patch history.** Migrations from v4 on are retained in `patches.txt`; CI proves the chain by restoring a v14 baseline and migrating through v15 to current ([Development](development.md)).
9. **Version constraints.** Python >= 3.14, Frappe >= 16.60 < 17 (`pyproject.toml`).

## 4. Directory layout

| Path | Maps to |
| --- | --- |
| `erpnext/<module>/doctype`, `report`, `page`, `print_format`, `web_form`, `dashboard_chart` | Frappe module convention (one folder per artefact) |
| `erpnext/hooks.py`, `erpnext/__init__.py`, `erpnext/patches.txt` | App registration, helpers (`get_region`, `allow_regional`), migration registry |
| `erpnext/controllers/` | Shared transaction base classes |
| `erpnext/public/` | Desk assets |
| `erpnext/www/`, `erpnext/templates/` | Website pages and portal templates |
| `banking/`, `islands/` | Standalone JS projects built into `erpnext/public/banking` and island bundles |
| `.github/` | CI, release, translation workflows and helpers |
| `pyproject.toml`, `.releaserc`, `.pre-commit-config.yaml` | Packaging, release and lint config |

## Coverage

| Path | What it is | Page or reason |
| --- | --- | --- |
| `erpnext/accounts/doctype` | Accounting doctypes (about 190 folders): Payment Entry, virtual Payment Reconciliation, Sales Invoice, Period Closing Voucher, Repost Accounting Ledger, Budget, Pricing Rule, Subscription | [Accounts](components/accounts.md) |
| `erpnext/accounts/report` | Accounting script reports; five have DuckDB snapshot entry points (four here, Stock Balance in stock) | [Accounts reports](components/accounts-reports.md) |
| `erpnext/accounts/print_format` | 39 standard print formats (JSON): document formats (Jinja) and 17 report formats | [Accounts](components/accounts.md) (print formats section); data files, no logic |
| `erpnext/accounts/*.py` (`general_ledger.py`, `utils.py`, `party.py`, `deferred_revenue.py`) | Posting engine, payment ledger writers and helpers | [Accounts](components/accounts.md) |
| `erpnext/stock/doctype` | Inventory doctypes, including Repost Item Valuation, Stock Closing Entry, Item Standard Cost, Stock Reservation Entry | [Stock](components/stock.md) |
| `erpnext/stock/*.py` | Valuation/ledger engine (`stock_ledger.py`, `valuation.py`) | [Stock](components/stock.md) |
| `erpnext/stock/report` | Stock script reports, some Report Builder only; integrity reports that queue reposts | [Stock reports](components/stock-reports.md) |
| `erpnext/manufacturing/doctype` | BOM, BOM Creator, Work Order, Job Card, Production Plan, MPS, Workstation | [Manufacturing](components/manufacturing.md) |
| `erpnext/manufacturing/report` | Manufacturing reports, including the MRP report that creates orders | [Manufacturing reports](components/manufacturing-reports.md) |
| `erpnext/manufacturing/page` | BOM browser, comparison tool, plant floor | [Manufacturing](components/manufacturing.md) |
| `erpnext/subcontracting` | Subcontracting orders, receipts, BOM, inward orders (with `erpnext/controllers/subcontracting_controller.py`) | [Subcontracting](components/subcontracting.md) |
| `erpnext/selling/doctype` | Customer (credit limit), Quotation, Sales Order, Proforma Invoice, Product Bundle | [Selling](components/selling.md) |
| `erpnext/selling/report` | Selling reports, with a shared target-variance module | [Selling reports](components/selling-reports.md) |
| `erpnext/selling/page`, `print_format` | POS and Sales Funnel pages, print formats | [Selling](components/selling.md) |
| `erpnext/buying` | Supplier, Purchase Order, RFQ and portal quoting, Supplier Quotation, scorecards, reports | [Buying](components/buying.md) |
| `erpnext/crm` | Lead, Prospect, Opportunity, campaigns, appointments, contracts, Frappe CRM sync API | [CRM](components/crm.md) |
| `erpnext/projects` | Projects, tasks, timesheets, costing engine | [Projects](components/projects.md) |
| `erpnext/assets` | Fixed assets, depreciation, maintenance | [Assets](components/assets.md) |
| `erpnext/support` | Issues, SLA engine, warranty | [Support](components/support.md) |
| `erpnext/quality_management` | Quality goals, reviews, procedure tree, feedback | [Quality Management](components/quality-management.md) |
| `erpnext/regional` | Country localisations (Italy e-invoicing, UAE VAT, US, address templates) and the `allow_regional` seam | [Regional](components/regional.md) |
| `erpnext/setup` | Company, install, wizard, exchange rates, authorization rules, transaction deletion, masters | [Setup](components/setup.md) |
| `erpnext/startup`, `erpnext/domains` | Boot payload, notification filters, domain definitions | [Setup](components/setup.md) |
| `erpnext/controllers` | Shared base classes | [Controllers](components/controllers.md) |
| `erpnext/public` | Desk JS/SCSS bundles | [Public client code](components/public-client.md) |
| `erpnext/templates`, `erpnext/www` | Website/portal pages | [Public client code](components/public-client.md), [Platform modules](components/platform-modules.md) |
| `banking` | React bank reconciliation SPA | [Banking app](components/banking-app.md) |
| `islands` | Vue islands (BOM browser, Project Overview/Costing) | [Islands](components/islands.md) |
| `erpnext/patches/v16_0` | v16 migrations (129 files); registered in `erpnext/patches.txt` (two sections, not ordered by folder) | [Patches](components/patches.md) |
| `erpnext/patches/v15_0` | v15 migrations (86 files) | [Patches](components/patches.md) |
| `erpnext/patches/v14_0` | v14 migrations (68 files) | [Patches](components/patches.md) |
| `erpnext/patches/v13_0` | v13 migrations (99 files) | [Patches](components/patches.md) |
| `erpnext/patches/v12_0` | v12 migrations (66 files) | [Patches](components/patches.md) |
| `erpnext/patches/v11_0` | v11 migrations (42 files) | [Patches](components/patches.md) |
| `erpnext/patches/v4_2` ... `v10_1` | Older migrations | [Patches](components/patches.md); historical |
| `erpnext/erpnext_integrations`, `telephony`, `communication`, `portal`, `shopping_cart`, `utilities`, `bulk_transaction`, `edi`, `maintenance`, `gettext`, `commands`, `tests` | Small supporting modules | [Platform modules](components/platform-modules.md) |
| `erpnext/locale` | Gettext catalogues: `main.pot` plus about 40 `<lang>.po` files | Translation data (Crowdin/POT workflows in [Development](development.md)); no code |
| `erpnext/modules.txt` | List of module names for Frappe | Config file, see [Setup](components/setup.md) |
| `.github` | Workflows and CI helpers | [Development](development.md) |
| `pyproject.toml`, `.releaserc`, `.pre-commit-config.yaml`, `.mergify.yml` | Build, release and lint config | [Development](development.md) |
| "directories too small to list" (about 355 files) | Remaining small folders (e.g. other modules' `page`, `web_form`, `notification`, `dashboard_chart` directories) | Covered under their parent module pages above |
