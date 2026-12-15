---
title: Regional (country localisations)
summary: Country code - Italy e-invoicing, UAE VAT and reverse charge, South Africa, US IRS 1099, address templates, and the allow_regional / regional_overrides seam with its region caveat.
order: 160
sources:
  - erpnext/regional
  - erpnext/utilities/regional.py
---

# Regional (country localisations)

`erpnext/regional/` (about 60 files) isolates behaviour that only applies in some countries. In `hooks.py` its module is code-only and displayed under Accounts (`code_only_modules["Regional"] = ["Accounts"]`).

## Three integration mechanisms

### 1. Function overrides (`allow_regional`)

`@erpnext.allow_regional` (`erpnext/__init__.py:136`) wraps a function. At call time `caller` calls `get_region()` **without arguments**, looks up `frappe.get_hooks("regional_overrides")[region]`, and if the function's dotted path `<module>.<function>` is present calls `frappe.get_attr(overrides[path][-1])` (the last registered override wins when several apps override the same function); otherwise it runs the original. `get_region(company=None)` (`erpnext/__init__.py:121`) returns the country of `company`, else of `frappe.local.flags.company`, else `frappe.flags.country` or the System Settings country. Because the decorator passes no company, **the region is the document's company only when the caller has set `frappe.flags.company`**: `AccountsController.validate` does this explicitly around `validate_regional` and `validate_einvoice_fields` with `temporary_flag("company", self.company)` (`erpnext/controllers/accounts_controller.py:392`), but other overridable calls resolve to the system country. Keep this in mind when adding an override.

Functions currently decorated (the extension points):

| Function | Used for |
| --- | --- |
| `erpnext/controllers/taxes_and_totals.py`: `update_itemised_tax_data`, `get_itemised_tax_breakup_header`, `get_itemised_tax_breakup_data`, `get_regional_round_off_accounts` | Item-wise tax columns and regional rounding accounts |
| `erpnext/controllers/accounts_controller.py`: `validate_regional`, `validate_einvoice_fields`, `update_gl_dict_with_regional_fields`, `get_advance_payment_entries_for_regional` | Document validation and GL row decoration |
| `erpnext/controllers/buying_controller.py`: `update_regional_item_valuation_rate` | Buying valuation |
| `erpnext/accounts/party.py`: `get_regional_address_details` | Party address details |
| `erpnext/accounts/doctype/sales_invoice/sales_invoice.py` and `purchase_invoice/purchase_invoice.py`: `make_regional_gl_entries` | Extra GL rows per invoice |
| `erpnext/assets/doctype/asset_depreciation_schedule/depreciation_methods.py` (a WDV method) | See [Assets](assets.md) |
| `erpnext/tests/test_regional.py`: `test_method` | Test fixture |

Only these are overridden by the hook table in `erpnext/hooks.py:718`:

| Country | Overridden function | Replacement |
| --- | --- | --- |
| United Arab Emirates | `erpnext.controllers.taxes_and_totals.update_itemised_tax_data` | `erpnext.regional.united_arab_emirates.utils.update_itemised_tax_data` |
| United Arab Emirates | `erpnext.accounts.doctype.purchase_invoice.purchase_invoice.make_regional_gl_entries` | `...united_arab_emirates.utils.make_regional_gl_entries` |
| Saudi Arabia | `update_itemised_tax_data` | the UAE implementation |
| Italy | `update_itemised_tax_data` | `erpnext.regional.italy.utils.update_itemised_tax_data` |
| Italy | `erpnext.controllers.accounts_controller.validate_regional` | `erpnext.regional.italy.utils.sales_invoice_validate` |
| France | `erpnext.tests.test_regional.test_method` | `erpnext.regional.france.utils.test_method` (test fixture; the `france` package is not present in this tree) |

`make_regional_gl_entries` exists as a no-op decorated stub in both `purchase_invoice.py` and `sales_invoice.py` (Sales Invoice calls it from `get_gl_entries`, see [Accounts](accounts.md)); only the Purchase Invoice one has an override, for the UAE.

### 2. Document event hooks

Registered unconditionally in `hooks.py` `doc_events`; the functions gate themselves on the company's country:

- Sales Invoice `on_submit` -> `italy.utils.sales_invoice_on_submit`, `on_cancel` -> `sales_invoice_on_cancel`; both return unless the Company country is Italy (accepting "Italy", "Italia", "Italian Republic" and "Repubblica Italiana") and the invoice is not an opening entry.
- Purchase Invoice `validate` -> `united_arab_emirates.utils.update_grand_total_for_rcm` and `validate_returns` (both return unless the Company country is United Arab Emirates).
- Address `validate` -> `italy.utils.set_state_code` (upper-cases `country_code`; for Italian addresses with a `state_code` field maps the state name through `state_codes`).
- Payment Entry and Sales Invoice `on_trash` -> `check_deletion_permission`: for a company in Nepal, a non-draft document cannot be deleted.
- Company `after_rename` -> `rename_vat_settings`: renames `UAE VAT Settings` and `South Africa VAT Settings` records to the new company name because the VAT reports look them up by name.

### 3. Country fixtures at company creation

`install_country_fixtures(company, country)` (`erpnext/setup/doctype/company/company.py:965`) imports `erpnext.regional.<scrubbed country>.setup.setup` and calls `setup(company, False)`; an `ImportError` is silently ignored (countries without a package get nothing), other errors are logged and re-raised as a user error ([Setup](setup.md)). Each `setup.py` typically adds custom fields (`make_custom_fields`), print formats and permissions. The United States setup runs its company-independent fixtures only when at most one US company exists. Patches also call these setup functions to retrofit existing sites (`erpnext/patches/v11_0/make_italian_localization_fields.py`, `v13_0/setup_uae_vat_fields.py`, `v12_0/create_irs_1099_field_united_states.py`).

## Italy e-invoicing

`erpnext/regional/italy/utils.py` implements FatturaPA generation for Sales Invoices.

1. **Validation** (`sales_invoice_validate`, reached through the `validate_regional` override): skipped for non-Sales-Invoice and opening invoices. It requires a company address with `pincode`, `city` and `country_code`, a company `fiscal_regime`, `tax_id` and `fiscal_code`, a customer fiscal code (individuals and public administrations) or tax id (businesses), a customer address, at least one tax row, and a tax-exemption reason on every zero-rate tax row; it copies the Mode of Payment code into each payment schedule row and fills each row's bank SWIFT (`set_payment_schedule_swift_number`, from `Bank`, since `fetch_from` cannot reach it).
2. **Submit** (`sales_invoice_on_submit`): every payment schedule row needs a Mode of Payment with a `mode_of_payment_code`; then `prepare_and_attach_invoice` builds the invoice context (`prepare_invoice`: document type TD01 invoice or TD04 credit note, transmission format FPA12 for public administration customers else FPR12, tax summary via `get_invoice_summary`, stamp duty row when an Actual charge of 2.0 exists, exemption reasons) and renders `erpnext/regional/italy/e-invoice.xml` with Jinja into a **private XML file** attached to the invoice, named `IT<tax id>_<5-digit progressive>.xml` using `make_autoname`. `generate_single_invoice` regenerates it (reusing the existing file name); cancel deletes the attachments.
3. **Export**: `export_invoices` zips the e-invoice attachments of submitted invoices matching filters (rows scoped through `get_list`).
4. **Purchase side**: doctype `Import Supplier Invoice` (`import_supplier_invoice.py`) reads FatturaPA XML or ZIP files, creates suppliers, addresses, UOMs and Purchase Invoices per file, skipping unreadable or signed files and refusing duplicates (`validate_invoice_not_imported`), and publishes progress; report `electronic_invoice_register` lists invoices.

## UAE VAT

`erpnext/regional/united_arab_emirates/utils.py`: `update_itemised_tax_data` computes per-item tax rate, tax amount and total, and sets `is_zero_rated` for items that are exports (a Sales Invoice whose customer address country differs from the company's) or flagged zero-rated. Reverse charge (`reverse_charge == "Y"` on Purchase Invoice): `update_grand_total_for_rcm` subtracts the VAT (taxes whose category is Total or Valuation and Total and whose account is listed in `UAE VAT Settings`) from totals, rounding and outstanding amount, and `make_regional_gl_entries` appends the corresponding GL rows; `validate_returns` rejects recoverable standard-rated expenses combined with reverse charge. `get_tax_accounts` throws if the company has no VAT accounts (outside tests). The `uae_vat_201` report builds the VAT 201 return figures per emirate (standard-rated sales, zero-rated, exempt, reverse charge, tourist tax, expenses) and checks the company's region.

## Other packages

| Package | Contents |
| --- | --- |
| `south_africa/` | `setup.py`; doctype `South Africa VAT Settings`; `accounts/doctype/south_africa_vat_account`. |
| `united_states/` | `setup.py` adds `irs_1099` on Supplier and an `exempt_from_sales_tax` check on Customer, Quotation, Sales Order and Sales Invoice, and enables the `IRS 1099 Form` print format; report `irs_1099`. |
| `australia/`, `turkey/` | `setup.py` only (`update_regional_tax_settings` for Australia). |
| `address_template/` | `setup.py` installs one Address Template per HTML file in `templates/` (file name -> country name; the template of the company's country becomes the default); countries missing from the Country table are logged and skipped. Templates: `germany`, `sweden`, `switzerland`, `united_states`, `denmark`, `croatia`, `luxembourg`, `taiwan`, `bosnia_and_herzegovina`. |
| `doctype/lower_deduction_certificate` | Tax-withholding certificate per supplier and Tax Withholding Category within one Fiscal Year: rate in [0, 100), positive limit, no overlapping validity for the same supplier, category and company; once used by a submitted Tax Withholding Entry the key fields freeze and deletion is refused; the PAN follows the supplier's tax id ([Accounts](accounts.md)). |
| `report/vat_audit_report` | Cross-country VAT audit. |
| `print_format/` | `tax_invoice`, `simplified_tax_invoice`, `detailed_tax_invoice`, `purchase_einvoice`, `irs_1099_form`. |

## Related

- `erpnext/utilities/regional.py` holds shared regional helpers (not read in detail).
- `erpnext/templates/pages/regional/` holds regional website pages.
- The asset depreciation WDV method is overridable via `allow_regional` ([Assets](assets.md)).
- The accounting dimension and tax machinery that regional code patches is in [Controllers](controllers.md) and [Accounts](accounts.md).

## Pitfalls

- Hooks that are listed unconditionally (Italian Sales Invoice `on_submit`) run for every site; gate regional hooks on the document's company country inside the function, as the existing ones do.
- Because `allow_regional` picks `overrides[function_path][-1]`, when several installed apps override the same function the last installed wins.
- An override is selected by the *ambient* region, not by the document in hand, unless `frappe.flags.company` is set around the call.
