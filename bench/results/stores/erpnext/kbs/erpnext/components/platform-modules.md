---
title: Platform and supporting modules
summary: Small modules that don't warrant their own page - integrations (Plaid), telephony, portal, shopping cart, utilities, bulk transactions, EDI, maintenance, communication, gettext extractors, tests, www pages.
order: 230
sources:
  - erpnext/erpnext_integrations
  - erpnext/telephony
  - erpnext/communication
  - erpnext/portal
  - erpnext/shopping_cart
  - erpnext/utilities
  - erpnext/bulk_transaction
  - erpnext/edi
  - erpnext/maintenance
  - erpnext/gettext
  - erpnext/commands
  - erpnext/tests
  - erpnext/www
  - erpnext/templates
---

# Platform and supporting modules

These directories are each too small for a dedicated component page. Several are *code-only modules* hidden from the module dock and shown inside another sidebar: in `erpnext/hooks.py`, `ERPNext Integrations`, `Utilities`, `Telephony`, `Communication`, `EDI` and `Bulk Transaction` appear under Setup; `Subcontracting` under Manufacturing; `Regional` under Accounts; `Maintenance` under Quality Management.

| Path | What it is |
| --- | --- |
| `erpnext/erpnext_integrations/` | `plaid_settings` (Plaid bank sync, see below) and `utils.get_webhook_address(connector_name, method, ...)`, which builds `https://<host>/api/method/erpnext.erpnext_integrations.connectors.<connector>.<method>`. The `connectors` package it points at is not in this tree. |
| `erpnext/telephony/` | `Call Log` (`call_log.py`: `link_existing_conversations` on Contact/Lead update, `add_call_summary_and_call_type`, company-scoped `has_permission`), `Incoming Call Settings` (+ handling schedule), `Voice Call Settings`, `Telephony Call Type`. Client: `erpnext/public/js/telephony.js` and `call_popup/` ([Public client code](public-client.md)); sounds `incoming-call`, `call-disconnect`, `numpad-touch` are registered in `hooks.py`. |
| `erpnext/communication/` | `Communication Medium` (+ time slots). |
| `erpnext/portal/` | `utils.create_customer_or_supplier` (hooked on `on_session_creation`) creates a party and contact for a portal user; `set_default_role` on `User.on_update`; doctypes `Website Attribute`, `Website Filter Field`. |
| `erpnext/shopping_cart/` | Only a `web_template` package and an empty `doctype` package remain; no logic of its own in this tree. |
| `erpnext/utilities/` | `transaction_base.py` (`TransactionBase`, parent of `AccountsController`), `bulk_transaction.py`, `activation.py` (onboarding help messages, `get_help_messages`), `naming.py`, `product.py` (`get_price`, `get_item_codes_by_attributes` for website), `party_import_provider.py` (`PartyImportProvider` for importing Customer/Supplier with contacts and addresses via `data_import_providers`), `email_template.py`, `query.py`, `regional.py`; doctypes `Video`, `Video Settings`, `Rename Tool`, `Portal User`; report `youtube_interactions`; a web form `addresses`. |
| `erpnext/bulk_transaction/` | `Bulk Transaction Log` and `Bulk Transaction Log Detail`. Execution logic is in `erpnext/utilities/bulk_transaction.py`: `transaction_processing` (POST) enqueues a `job` mapping documents from one doctype to another with per-document `task`; `retry` (hourly maintenance) re-runs failures; client `erpnext/public/js/bulk_transaction_processing.js`. |
| `erpnext/edi/` | `Code List` (+ import helper `code_list_import.py`) and `Common Code` for UN/CEFACT-style code lists; list-view import scripts are wired through `doctype_list_js`. |
| `erpnext/maintenance/` | `Maintenance Schedule` (+ detail, item) and `Maintenance Visit` (+ purpose); created from Sales Order, Sales Invoice and Warranty Claim mappers; report `maintenance_schedules`. |
| `erpnext/gettext/extractors/` | Babel message extractors (`incoterms.py`, `uom_data.py`, `lines_from_txt_file.py`) for translatable fixture data; referenced from `babel_extractors.csv` at the repo root. |
| `erpnext/commands/` | Empty `commands = []` list: the app registers no bench CLI commands (`erpnext/commands/__init__.py`). |
| `erpnext/www/` | Website pages: `banking.py` (SPA host), `book_appointment/` (+ `verify/`), `support/`, `payment_setup_certification.*`; empty `all-products`, `shop-by-category`, `lms`, `book-appointment` packages. |
| `erpnext/templates/` | Portal page controllers (`erpnext/templates/pages/order.py`, `rfq.py`, `material_request_info.py`, `task_info.py`, `projects.py`, `partners.py`, `help.py`, `search_help.py`), `utils.send_message`, empty packages for generators and includes. |
| `erpnext/tests/` | Cross-cutting tests (`test_init.py`, `test_perf.py`, `test_point_of_sale.py`, `test_zform_loads.py`, `test_whitelisted_methods_post_only.py`, `test_link_target_permissions.py`, `test_notifications.py`, patch tests), `bootstrap_test_data.py` and `utils.py` (the `ERPNextTestSuite` base used across the tree). |

## Plaid bank sync

`PlaidSettings` (`plaid_settings.py:17`) and `PlaidConnector` (`plaid_connector.py:8`) integrate with the Plaid API using the `plaid-python` package (`plaid.Client(client_id=..., secret=..., environment=plaid_env)`). The Link UI loads `https://cdn.plaid.com/link/v2/stable/link-initialize.js` (`plaid_settings.js`, `bank.js`). Whitelisted POST methods: `get_plaid_configuration`, `add_institution`, `add_bank_accounts`, `enqueue_synchronization`, `get_link_token_for_update`, `update_bank_account_ids`. `sync_transactions` pulls transactions and `new_bank_transaction` creates `Bank Transaction` documents; `automatic_synchronization` runs from the hourly maintenance queue. These feed [Banking app](banking-app.md).

## YouTube tracking

`erpnext/utilities/doctype/video/video.py` uses `pyyoutube.Api` (package `python-youtube`) to fetch statistics for a Video's `youtube_video_id`; `update_youtube_data` is scheduled hourly (maintenance) and checks `Video Settings.enable_youtube_tracking` and an update interval.

## Maps and other third-party libraries

`googlemaps` is declared in `pyproject.toml` (integration dependencies); this survey did not trace where it is called (presumably the Delivery Trip route logic in [Stock](stock.md) - not verified). `holidays` supports holiday-list generation, `rapidfuzz` fuzzy matching, `barcodenumber` barcode validation, `Unidecode` transliteration (declared in `pyproject.toml`; call sites not traced).

## Hooks surface (summary)

`erpnext/hooks.py` is the integration spine; besides what other pages cite: `bot_parsers = ["erpnext.utilities.bot.FindItemBot"]`, `get_site_info`, `treeviews`, `calendars`, `naming_series_variables` (`FY`, `ABBR`, `MM`, ... resolved by `erpnext.accounts.utils.parse_naming_series_variable`), `payment_gateway_enabled`, `communication_doctypes`, `advance_payment_receivable_doctypes`, `jinja.methods`, `period_closing_doctypes`, `default_log_clearing_doctypes` and `export_python_type_annotations = True`. `bot_parsers` points at `erpnext.utilities.bot`, which does not appear in the file listing of `erpnext/utilities/` (only `bot` is referenced in hooks; existence not verified).
