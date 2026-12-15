---
title: CRM (leads, opportunities, campaigns, appointments)
summary: Pre-sales - Lead, Prospect, Opportunity status rules, Email Campaign, Appointment booking with agent assignment, Contract, Frappe CRM sync API, conversion chain, scheduled jobs.
order: 120
sources:
  - erpnext/crm
  - erpnext/telephony
  - erpnext/communication
---

# CRM (leads, opportunities, campaigns, appointments)

`erpnext/crm/` has about 137 files: 26 doctype folders, 9 reports, `utils.py` (activity linking helpers and the `CRMNote` mixin) and `frappe_crm_api.py` (inbound sync from the separate Frappe CRM app). Telephony ([Platform and supporting modules](platform-modules.md)) feeds it call logs.

## Doctypes

| Doctype | Notes |
| --- | --- |
| `Lead` | `Lead(SellingController, CRMNote)` (`erpnext/crm/doctype/lead/lead.py:22`). See below. |
| `Prospect` (+ `Prospect Lead`, `Prospect Opportunity`) | `Prospect(CRMNote)` (`erpnext/crm/doctype/prospect/prospect.py:15`): company-level grouping of leads and opportunities; `make_customer`, `make_opportunity`. |
| `Opportunity` (+ item, lost reason) | `Opportunity(TransactionBase, CRMNote)` (`erpnext/crm/doctype/opportunity/opportunity.py:35`). See below. |
| `CRM Note` | Child table of notes on Lead, Prospect and Opportunity; the behaviour is the `CRMNote` class in `erpnext/crm/utils.py:289` (`add_note`, `edit_note`, `delete_note`, `notify_mentions`). The notes UI is `erpnext/public/js/utils/crm_activities.js`. |
| `Campaign`, `Email Campaign`, `Campaign Email Schedule` | Drip email schedules, see below. |
| `Appointment`, `Appointment Booking Settings`, `Appointment Booking Slots`, `Availability Of Slots` | Public booking at `/book_appointment` (`erpnext/www/book_appointment/`), see below. |
| `Contract`, `Contract Template`, fulfilment checklist | Party contracts with date-derived status and party-scoped access, see below. |
| `Competitor`, `Market Segment`, `Sales Stage`, `Opportunity Type`, `Opportunity Lost Reason`, `Frappe CRM Allowed User`, `CRM Settings` | Masters and settings. |

## Lead

- `validate` normalises the name (`lead_name` from first/middle/last name, else company name, else the local part of the email), title, status and email uniqueness (a duplicate email throws unless `CRM Settings.allow_lead_duplication_based_on_emails`). A lead whose owner is `Guest` loses the owner. `set_status` leaves "Do Not Contact" alone and otherwise lets the status engine derive it (Lead status reacts to Opportunities and Quotations: `has_opportunity`, `has_quotation`, `has_lost_quotation`, `has_customer`), then mirrors it onto the Prospect row (`update_prospect`).
- `before_insert`: with `CRM Settings.auto_creation_of_contact` a Contact is created and linked after insert (or an existing Customer contact reused when the lead came from an existing customer).
- `on_trash` unlinks Issues, deletes Contacts and Addresses that belong to the lead alone (unlinking shared ones) and removes the lead from Prospects.
- Mappers: `make_customer` (customer type Company when a company name exists, else Individual; carries default address and contact), `make_opportunity`, `make_quotation` (sets `quotation_to = "Lead"` and recalculates taxes); all refuse a disabled lead (`validate_lead_is_enabled`). `make_lead_from_communication` reuses a lead found by sender email or phone, else inserts one with `ignore_mandatory`, then links the Communication; `get_leads_with_phone_number` matches phone, WhatsApp and mobile numbers on a normalised key for call matching; `add_lead_to_prospect` and `create_prospect_and_contact` are whitelisted helpers.

## Opportunity

- `validate` (line 137) runs: opportunity type, lead validation, `make_new_lead_if_required` (an opportunity with only a contact email picks an existing Customer by contact email, else an existing Lead, else **creates a Lead** from the email and capitalised local part), `opportunity_from` must be Lead, Customer or Prospect, items and quantities, party contact/address, field mapping from the party, status, `lost_on`, exchange rate and totals.
- **Status is driven by Quotations.** `validate_status` refuses a manual status that contradicts the linked submitted Quotations: "Lost" is refused while an active Quotation exists, "Quotation" or "Converted" can only be set to match `get_quotation_status` (Converted when a Quotation is Ordered/Partially Ordered, Quotation when one is active), and a Converted opportunity cannot be changed. `declare_enquiry_lost` requires at least one lost reason and no active Quotation.
- Side effects: `after_insert` for a Lead party updates the lead's status, moves its open ToDos and Events to the opportunity (`link_open_tasks`, `link_open_events`) and, when `CRM Settings.carry_forward_communication_and_comments` is set, copies comments and links communications from the Lead or Prospect (`erpnext/crm/utils.py`). `on_update` upserts a row in the Prospect's `opportunities` table and removes the row from the previous Prospect if the party changed; changing status refreshes the Lead's status.
- Mappers: `make_quotation` (sets exchange rate for selling, default taxes, `enq_no`; items map with `prevdoc_docname`), `make_request_for_quotation`, `make_supplier_quotation`, `make_customer` (refuses when a Customer already exists for the opportunity or lead), `make_opportunity_from_communication`.
- `auto_close_opportunity` (daily): sets `Replied` opportunities not modified for `CRM Settings.close_opportunity_after_days` (default 15; the docstring says 7) to `Closed`.

## Prospect

`validate_leads` allows each lead in at most one Prospect (the error hides the other Prospect's name if the user cannot read it). `after_insert` carries comments, communications and open events over from each lead and opportunity row; `on_update` adds the Prospect to the leads' Contact and Address links. `make_customer` (type Company; refuses a Prospect already converted, checks create permission; a single lead is converted together) and `make_opportunity` map with permissions enforced.

## Campaigns and email

`Email Campaign` (`erpnext/crm/doctype/email_campaign/email_campaign.py:13`) subscribes a Lead, Contact or Email Group to a Campaign starting at `start_date`: the end date is start + the longest `send_after_days` of the Campaign's schedule, duplicates in `Scheduled`/`In Progress` are rejected, and unsubscribed recipients are refused. Status is derived by date (`Scheduled` -> `In Progress` -> `Completed`), `Unsubscribed` is sticky. The daily `send_email_to_leads_or_contacts` first refreshes statuses and end dates, then for each active campaign sends every schedule step whose `start_date + send_after_days` is today and that has no Communication yet (`is_step_sent`), using the step's Email Template; Email Group recipients exclude unsubscribed members. Errors are logged per step so one failure does not stop the run. Unsubscribing hooks `Email Unsubscribe.after_insert` -> `unsubscribe_recipient`.

## Appointment booking

`Appointment` (`erpnext/crm/doctype/appointment/appointment.py:25`) combines public portal booking with agent assignment and capacity limits.

- **Portal flow**: a portal booking starts `Unverified` and sends a confirmation email whose link carries a one-time key (only its SHA-256 hash is stored in `verification_token`); verification sets `email_verified` and `Open`. Manually created appointments may not be `Unverified`. `handle_expired_unverified_appointments` (hourly) closes or deletes unverified bookings older than the link-expiry window, per `Appointment Booking Settings.action_for_expired_unverified_appointments`.
- **Validation**: no past times; when scheduling is enabled, within `advance_booking_days`, not on a holiday of the settings' Holiday List, inside an `Availability Of Slots` window for the weekday, and on the slot grid for portal bookings. `validate_available_time_slot` locks the `Appointment Booking Settings` row (`lock_booking_capacity`) to serialise capacity checks and refuses when overlapping non-closed, non-unverified appointments reach `number_of_agents`.
- **Materialisation** (once verified or manually created): link or create the party (`link_customer_lead`: match Customer, then Lead by email or contact email, else create a Lead with the customer details as a note), `auto_assign` an agent (the assignee of the party's latest Opportunity if free, else the agent with the lowest workload that day among `agent_list`), share the document with the agent, create a public calendar `Event` with the party and the agent's Employee as participants, and keep the Event and ToDos in sync on reschedule or status change (`reassign_if_agent_busy`).

## Contract

`Contract` (`erpnext/crm/doctype/contract/contract.py:20`): An unsigned contract has status `Unsigned`; a signed one is `Active` or `Inactive` by start and end date (`get_status`; a blank end date means open-ended). `update_status_for_contracts` (daily) refreshes signed submitted contracts and marks overdue unfulfilled ones `Lapsed` (`set_lapsed_fulfilment_status`); `update_fulfilment_status` derives Unfulfilled / Partially Fulfilled / Fulfilled from the ticked terms. Signature and fulfilment terms cannot change after submit (`validate_signature_unchanged`, `validate_fulfilment_terms_unchanged`). `ContractPartyAccess` restricts which party contracts a user can see; it backs the `has_permission` and `get_permission_query_conditions` hooks registered for `Contract` in `hooks.py`.

## Frappe CRM synchronisation

`erpnext/crm/frappe_crm_api.py` exposes whitelisted `create_prospect_against_crm_deal` and `create_customer` that a separate Frappe CRM site calls to push a Deal into ERPNext as a Prospect or Customer (with Contacts and Address). Both call `validate_frappe_crm_sync`: `CRM Settings.enable_frappe_crm_data_synchronization` must be on, and unless the `crm` app is installed on the same site the caller must be listed in `CRM Settings.allowed_users`. Customer creation copies only whitelisted fields (`CUSTOMER_ALLOWED_FIELDS`) and errors are logged, not raised. Saving `CRM Settings` with sync on adds a `crm_deal` custom field to Quotation and Customer. `after_app_install` / `after_app_uninstall` in `erpnext/setup/install.py` clear the allowed users when `crm` is installed and switch sync off when it is removed ([Setup](setup.md)).

## Conversion chain

```mermaid
flowchart LR
    comm["Communication (email, call)"] -->|"make_lead_from_communication"| lead["Lead"]
    crmapp["Frappe CRM Deal"] -->|"frappe_crm_api"| prospect["Prospect"]
    lead -->|"make_opportunity"| opp["Opportunity"]
    lead -->|"make_customer"| cust["Customer"]
    prospect -->|"make_opportunity / make_customer"| opp
    opp -->|"make_quotation"| quo["Quotation"]
    opp -->|"make_customer"| cust
    quo -->|"status feeds back"| opp
    quo -->|"make_sales_order"| so["Sales Order"]
```

## Hooks and automation

`erpnext/hooks.py` links CRM into Frappe's core documents:

- `Communication.after_insert`: `link_communications_with_prospect` (adds a Prospect timeline link when the referenced Lead or Opportunity belongs to one) and `update_modified_timestamp` (bumps a Lead or Opportunity when a received mail arrives and `CRM Settings.update_timestamp_on_new_communication` is on); `Event.after_insert`: `link_events_with_prospect`.
- `Contact.validate`: `update_lead_phone_numbers` (copies primary phone and mobile to the Lead and re-links call logs); `Contact.on_update` and `Lead.on_update`: `link_existing_conversations` (telephony Call Log).
- `Contact Us Settings.on_update`: `disable_opportunity_creation_on_contact_us_disabled`.
- Daily: `open_leads_opportunities_based_on_todays_event` reopens Leads (status Lead/Replied/Interested) and Opportunities (Replied) that have an open Event today.
- `user_data_fields` registers Lead (`email_id`) and Opportunity (`contact_email`) redaction fields for personal-data deletion.

## Reports

`erpnext/crm/report/`: `lead_details`, `lead_conversion_time`, `lead_owner_efficiency`, `campaign_efficiency`, `first_response_time_for_opportunity`, `lost_opportunity`, `opportunity_summary_by_sales_stage`, `prospects_engaged_but_not_converted`, `sales_pipeline_analytics` (report code was not read for this page). The selling-side [Sales Funnel page](selling.md) reads Opportunities as well.
