---
title: Public client code (erpnext/public)
summary: Desk-side JavaScript and SCSS bundles served as /assets/erpnext - form controllers, quick entries, POS, BOM Creator viewer, report filter helpers - registered through hooks.py.
order: 190
sources:
  - erpnext/public
  - erpnext/templates
---

# Public client code (`erpnext/public`)

`erpnext/public/` (about 70 source files) is what the browser loads into the Frappe desk. It is plain ES modules and SCSS compiled by Frappe's asset pipeline into `erpnext.bundle.js`, `erpnext.bundle.css`, `erpnext-web.bundle.css` and `email_erpnext.bundle.css` (names set by `app_include_js`, `app_include_css`, `web_include_css`, `email_css` in `erpnext/hooks.py:50-53`). Icons: `erpnext/public/icons/` (`pos-icons.svg`, `module-icons.svg`, listed in `app_include_icons`). The built banking SPA is output into `erpnext/public/banking/` (git-ignored via `erpnext/public/.gitignore`; see [Banking app](banking-app.md)). Per-doctype form scripts (`<doctype>.js`) are *not* here; they sit beside each doctype in the Python tree.

## Entry bundle

`erpnext/public/js/erpnext.bundle.js` imports (in order): `utils`, `stock_reservation`, `queries`, `sms_manager`, `utils/party`, `controllers/stock_controller`, `utils/serial_no_batch_selector`, `payment/payments`, plant-floor visual (`plant_floor_visual/visual_plant`), `controllers/taxes_and_totals`, `controllers/transaction`, item selector, `help_links`, `sidebar_banners`, quick entries (`contact_address`, `customer`, `supplier`, `item`), `call_popup/call_popup`, `utils/dimension_tree_filter`, `utils/ledger_preview`, `utils/unreconcile`, `utils/barcode_scanner`, `telephony`, `bulk_transaction_processing`, `utils/crm_activities`, `controllers/accounts`, `utils/landed_taxes_and_charges_common`, `utils/sales_common`, `controllers/buying`, `utils/demo`, `financial_statements`, `sales_trends_filters`, `purchase_trends_filters`, `subcontracting_inward_report_filters`. Because everything is in one bundle, `erpnext.*` namespaces are global in the desk.

Additional bundles: `point-of-sale.bundle.js` (imports the `pos_*.js` files from `erpnext/selling/page/point_of_sale/`), `erpnext/public/js/bom_creator/bom_creator.bundle.js`, `bank-reconciliation-tool.bundle.js`, `item-dashboard.bundle.js`.

## Controller class chain (client)

| File | Class | Extends |
| --- | --- | --- |
| `erpnext/public/js/controllers/accounts.js` | `erpnext.accounts.taxes`, `payment_triggers`, `pos` helpers | - |
| `erpnext/public/js/payment/payments.js` | `erpnext.payments` | (base of the chain; parent not checked) |
| `erpnext/public/js/controllers/taxes_and_totals.js` | `erpnext.taxes_and_totals` | `erpnext.payments` |
| `erpnext/public/js/controllers/transaction.js` | `erpnext.TransactionController` (about 3,600 lines) | `erpnext.taxes_and_totals` |
| `erpnext/public/js/controllers/stock_controller.js` | `erpnext.stock.StockController` | `frappe.ui.form.Controller` |
| `erpnext/public/js/controllers/buying.js` | `erpnext.buying` helpers (`link_to_mrs`, `get_default_bom`, `get_items_from_product_bundle`) | - |

`TransactionController` mirrors the server's `AccountsController` stack ([Controllers](controllers.md)): it recalculates rate/discount/margin client-side for each row, drives barcode scanning (`erpnext.utils.BarcodeScanner`), serial/batch selection (`erpnext.show_serial_batch_selector`) and putaway rules (`erpnext.apply_putaway_rule`). A comment at the top says the quality-inspection purpose lists must be kept in sync with `QI_INCOMING_PURPOSES` / `QI_OUTGOING_PURPOSES` in `stock_controller.py` - duplicated logic across the client/server boundary.

## Other areas

| Path | Purpose |
| --- | --- |
| `js/utils/` | `barcode_scanner`, `item_selector`, quick-entry dialogs, `ledger_preview`, `unreconcile`, `serial_no_batch_selector`, `dimension_tree_filter`, `party`, `sales_common`, `demo`. |
| `js/bom_creator/` | Model/design view for BOM Creator, with loaders and a viewer for design files (`design_view.js`, `model_loaders.js`, `model_viewer.js`, `placement_*`, `parts_table.js`, `operations_editor.js`); exported as `erpnext.manufacturing.BOMCreatorView`. See [Manufacturing](manufacturing.md). |
| `js/bank_reconciliation_tool/` | Legacy desk bank reconciliation widgets (`data_table_manager`, `dialog_manager`, `number_card`). |
| `js/call_popup/`, `erpnext/public/js/telephony.js` | Incoming-call popup and click-to-call for the telephony module. |
| `erpnext/public/js/projects/timer.js` | Timesheet timer. |
| `erpnext/public/js/financial_statements.js`, `*_trends_filters.js`, `stock_*`, `purchase_trends_filters.js` | Shared filter definitions for reports (e.g. `erpnext.sales_trends_filters.filters` used by `sales_order_trends.js`). |
| `erpnext/public/js/setup_wizard.js` | Setup-wizard slides (`setup_wizard_requires` in hooks). |
| `erpnext/public/js/party_overview.js`, `customer_overview.js`, `supplier_overview.js`, `party_items.js`, `address.js`, `contact.js`, `communication.js`, `event.js`, `newsletter.js`, `sales_order_proforma.js` | Extensions attached to Frappe doctypes through `doctype_js` in `erpnext/hooks.py`. |
| `erpnext/public/js/print.js` | Attached as `page_js["print"]`. |
| `scss/` | `erpnext.bundle.scss`, `erpnext-web.bundle.scss`, `erpnext_email.bundle.scss`, `point-of-sale.scss`, `project.scss`, `call_popup.scss`, `order-page.scss`, `party_overview.scss`, `website.scss`. |

## Point of Sale client

The POS single page lives in `erpnext/selling/page/point_of_sale/` as `pos_controller.js`, `pos_item_selector.js`, `pos_item_cart.js`, `pos_item_details.js`, `pos_number_pad.js`, `pos_payment.js`, `pos_past_order_list.js`, `pos_past_order_summary.js`, bundled by `point-of-sale.bundle.js`; server endpoints are in `point_of_sale.py` ([Selling](selling.md)).

## Website templates

`erpnext/templates/` holds Jinja/Python for portal pages (`erpnext/templates/pages/order.py`, `rfq.py`, `material_request_info.py`, `task_info.py`, `projects.py`, `partners.py`, `help.py`, `search_help.py`), referenced by `website_route_rules` in `hooks.py`. `erpnext.templates.utils.send_message` overrides `frappe.www.contact.send_message` via `override_whitelisted_methods`.

## Build and lint

Prettier/ESLint run through pre-commit (`.pre-commit-config.yaml`) with `.eslintrc` at the repo root and `erpnext/.stylelintrc` for styles; `erpnext/public/dist/` is excluded (generated output). The Vue/React front-ends are separate projects: [Islands](islands.md) and [Banking app](banking-app.md).
