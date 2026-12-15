---
title: ERPNext knowledge base
summary: ERPNext is an open-source ERP delivered as a Frappe app, covering accounting, stock, manufacturing, selling, buying, CRM, projects, assets, support and quality, with a React banking SPA and Vue islands.
order: 0
sources:
  - README.md
  - pyproject.toml
  - erpnext/hooks.py
---

# ERPNext knowledge base

## What this repository is

`frappe/erpnext` (version 16.63.0, branch `version-16`, GPL-3.0) is a 100% open-source ERP system built as an *app* for the Frappe framework. It runs inside a Frappe bench: the framework provides the web server, ORM, REST API, permissions, desk UI, scheduler and workers, while this repository supplies the business domain - doctypes (schema JSON plus Python controller), reports, pages, hooks, migration patches and front-end assets. Install is `bench get-app` + `bench --site <site> install-app erpnext`.

It is for companies that want one system for invoicing and the general ledger, inventory and warehousing, manufacturing (BOMs, work orders, planning, subcontracting), order management (quotation to delivery to invoice and back through purchasing), CRM, projects and timesheets, fixed assets and depreciation, support with SLAs, and quality management. Country-specific tax and e-invoicing logic is isolated in `erpnext/regional`.

Most business logic lives in about 25 Python modules under `erpnext/`, all sharing a controller class hierarchy in `erpnext/controllers` (`AccountsController -> StockController -> Selling/Buying/SubcontractingController`). Two newer standalone front-end projects sit beside the Python package: `banking/` (React 19, bank reconciliation and statement import at `/banking`) and `islands/` (Vue 3 widgets for the Project and BOM views).

## Main technologies

- Python >= 3.14 on Frappe >= 16.60 (`pyproject.toml`), MariaDB or PostgreSQL, Redis; flit build.
- Desk JavaScript/SCSS bundles (`erpnext/public`); React 19 + Vite + Tailwind 4 (`banking`); Vue 3 + frappe-ui + Vite (`islands`).
- Third-party: Plaid, Frankfurter/exchangerate.host (FX rates), YouTube Data API, `pdfplumber`, `mt-940`, `googlemaps`, `holidays`, `rapidfuzz`.
- GitHub Actions CI with sharded Frappe test runs, a v14-to-current patch test, Ruff/ESLint/Prettier pre-commit, semantic-release.

```mermaid
flowchart LR
    user["Desk, portal and public users"] --> frappe["Frappe framework (web, ORM, scheduler)"]
    subgraph repo["This repository"]
        server["erpnext Python modules and controllers"]
        desk["erpnext/public desk bundles"]
        bank["banking React SPA"]
        isl["islands Vue widgets"]
    end
    frappe --- server
    frappe --- desk
    frappe --- bank
    frappe --- isl
    frappe --> db[("MariaDB / PostgreSQL")]
    server --> ext["Plaid, FX rate APIs, YouTube"]
```

## Pages

### Overview

- [Architecture](architecture.md) - C4 context and container views, design decisions, directory mapping and the full coverage table.
- [Interfaces](interfaces.md) - Whitelisted API methods, portal routes, realtime events, hook extension points, scheduled jobs, packages, databases and third-party services provided and consumed.
- [Runtime flows](flows.md) - Sequence diagrams for order-to-cash, procure-to-pay, GL posting, stock reposting, manufacturing, depreciation, bank reconciliation, project costing and SLA application.
- [Data model](data-model.md) - Doctype-as-schema storage, ledger tables, core entity relationships, nested sets and migrations.
- [Development, testing and release](development.md) - Bench setup, front-end builds, linting, tests, CI workflows and semantic-release.
- [Glossary](glossary.md) - Domain and Frappe terms used throughout the code.

### Components

- [Transaction controllers](components/controllers.md) - Shared Python base classes (AccountsController, StockController, Buying/Selling/Subcontracting) and helpers every voucher inherits.
- [Accounts](components/accounts.md) - GL posting pipeline and reversal (immutable ledger option), payment ledger, Payment Entry, virtual Payment Reconciliation, Sales Invoice submit order, Period Closing Voucher, repost, budgets, pricing rules, subscriptions and the 39 print formats.
- [Accounts reports](components/accounts-reports.md) - Financial statements and the template engine, closing-balance openings, DuckDB snapshot variants, receivable/payable ageing from the Payment Ledger, registers, banking and tax reports.
- [Banking app](components/banking-app.md) - React SPA for bank reconciliation and statement import, and the server methods it calls (plus Plaid sync).
- [Stock](components/stock.md) - Stock Ledger engine and valuation methods (FIFO, LIFO, Moving Average, Standard Cost), Bin, Repost Item Valuation scheduling, Stock Closing Entry, reservations, serial/batch bundles, Stock Entry, receipts, Landed Cost.
- [Stock reports](components/stock-reports.md) - Stock Balance (closing-balance openings, DuckDB snapshot), ledger and FIFO ageing, batch/serial reports, and integrity checks that can queue reposts.
- [Manufacturing](components/manufacturing.md) - BOM costing and level-wise bulk updates, BOM Creator revisions, Work Order status and Job Card scheduling, Production Plan, MPS, Workstation and the BOM browser page.
- [Manufacturing reports](components/manufacturing-reports.md) - MRP report (netting, lead time, order creation), exponential-smoothing forecast, work order summary, production planning and other reports.
- [Subcontracting](components/subcontracting.md) - Subcontracting Order, Receipt, BOM and the inward-order flow: raw-material backflush modes, receipt costing and GL, reservations, SubcontractingController.
- [Selling](components/selling.md) - Customer credit limit and overdue checks, Quotation, Sales Order (reservation, delivery schedules), Product Bundle, Proforma Invoice, Point of Sale and Sales Funnel pages.
- [Selling reports](components/selling-reports.md) - Sales analytics (including the all-documents mode), sales order analysis, target-variance reports, pending items for purchase request.
- [Buying](components/buying.md) - Supplier holds, Purchase Order status updaters and subcontracting, RFQ with portal quoting, Supplier Quotation, Supplier Scorecard standings and procurement reports.
- [CRM](components/crm.md) - Lead, Prospect, Opportunity (quotation-driven status), email campaigns, appointment booking, contracts, Frappe CRM sync API and the conversion chain.
- [Projects](components/projects.md) - Project, Task, Timesheet, templates and the on-demand costing/overview engine behind the island tabs.
- [Assets](components/assets.md) - Fixed assets, depreciation schedules and methods, capitalization, CWIP, repairs and maintenance.
- [Support](components/support.md) - Issue, Warranty Claim and the hold-aware SLA engine applied to any eligible doctype by a wildcard validate hook.
- [Quality Management](components/quality-management.md) - Quality goals with scheduled reviews, the synchronised procedures tree, actions, meetings and feedback.
- [Regional](components/regional.md) - Country localisations (Italy e-invoicing, UAE VAT, South Africa, US, address templates) and the allow_regional / regional_overrides mechanism with its region-resolution caveat.
- [Setup](components/setup.md) - Company creation and validation, after_install, setup wizard stages, exchange-rate resolution, Authorization Rules, Transaction Deletion Record, demo data and boot payload.
- [Patches](components/patches.md) - Version-ordered migration scripts, patches.txt sections and ordering, and the idioms patches use (chunked backfills, reload_doc, module deletions).
- [Public client code](components/public-client.md) - Desk JS/SCSS bundles, client controllers, POS client and report filter helpers.
- [Islands](components/islands.md) - Vue micro-frontends (BOM browser, Project Overview, Project Costing) and how forms mount them.
- [Platform and supporting modules](components/platform-modules.md) - Plaid integration, telephony, portal, utilities, bulk transactions, EDI, maintenance, tests and website pages.
