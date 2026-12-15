---
title: Support (issues, SLAs, warranty)
summary: Support - Issue (portal limits, split, auto-close), the SLA engine applied to any eligible doctype by a wildcard validate hook with hold-aware deadlines, Warranty Claim.
order: 170
sources:
  - erpnext/support
  - erpnext/www/support
---

# Support (issues, SLAs, warranty)

`erpnext/support/` (about 60 files) is small in doctypes but contains the repository's generic **SLA engine**, which hooks into every document save.

## Doctypes

| Doctype | Notes |
| --- | --- |
| `Issue` | `Issue(Document)` (`erpnext/support/doctype/issue/issue.py:32`). See below. |
| `Service Level Agreement` | `ServiceLevelAgreement(Document)` (`erpnext/support/doctype/service_level_agreement/service_level_agreement.py:33`): response/resolution targets per priority (`Service Level Priority`) with working hours (`Service Day`), hold statuses (`Pause SLA On Status`) and fulfilment statuses (`SLA Fulfilled On Status`); can target any eligible doctype. |
| `Warranty Claim` | `WarrantyClaim(TransactionBase)`. See below. |
| `Issue Type`, `Issue Priority`, `Support Settings`, `Support Search Source` | Masters and configuration. `Support Settings` holds `track_service_level_agreement` (master switch), `allow_resetting_service_level_agreement`, `close_issue_after_days` and the forum/search-source settings. |

Reports: `first_response_time_for_issues`, `issue_analytics`, `issue_summary`, `support_hour_distribution`. A portal web form `issues` is in `erpnext/support/web_form/`, and `/support` pages live under `erpnext/www/support/` (index.py and index.html).

## Issue

- `validate`: for a portal or web-form user (`is_website_user()` or `frappe.flags.in_web_form`) `restore_staff_only_fields` resets `customer` and `status` to their stored values (or `None` / "Open" for a new issue), because web forms save with `ignore_permissions`; `raised_by` defaults to the session user; `set_lead_contact` looks up a Lead by the sender's email, then a Contact (and through it the Customer), and defaults the company from the Lead or the global default; `opening_time` is set from creation. An issue created via the customer portal gets a Communication on its timeline (`create_communication`).
- `before_save` runs after the SLA hook: an issue *without* an SLA still records resolution metrics (`record_resolution_metrics` -> `handle_status_change` with no hold statuses and `Resolved`/`Closed` as fulfilment statuses). `on_change` closes all assignments when status becomes Resolved or Closed.
- `split_issue` (POST, requires write): copies the issue, resets status, first-response and resolution fields and the SLA (new `service_level_agreement_creation`, agreement status "First Response Due"), moves every Communication on the timeline from the chosen one onward, whether it references the issue directly or only through a timeline link (ordered by `(communication_date, name)` so same-second messages are not split arbitrarily), and adds an Info comment.
- `auto_close_tickets` (daily): when `Support Settings.close_issue_after_days` is non-zero, `Replied` issues not modified for that long are set to `Closed` with permissions and mandatory checks bypassed.
- Portal: `get_issue_list` filters a website user's list to their customers (via `get_parents_for_user("Customer")`) or to issues they raised; `has_website_permission` lets a user change only issues they raised, while other issues of their customer are read/print only.
- `make_issue_from_communication` (POST) requires read on the Communication, derives `raised_by` from the sender (or first recipient for sent mail) and links the Communication; `make_task` maps to a Task; `set_status` and `set_multiple_status` check write permission per issue; `update_issue` clears `contact` when a Contact is deleted (`doc_events["Contact"]["on_trash"]`).
- **First response time** (`calculate_first_response_time`): measured in working time of the SLA's support hours (`support_and_resolution`), handling responses on the same day (inside or outside working hours), on the next day, and after more days (`calculate_initial_frt`); a response entirely outside working hours counts as 1.0 second because zero would be recomputed on the next reply. `set_first_response_time` runs on `Communication.after_insert` for issues with an SLA; `reopen_issue_without_sla` undoes the resolution metrics when a received mail reopens an issue that has no SLA.

## The SLA engine

`erpnext/hooks.py` registers, under `doc_events["*"]["validate"]`, `erpnext.support.doctype.service_level_agreement.service_level_agreement.apply`, so **every document save calls `apply(doc)`** (`service_level_agreement.py:523`).

```mermaid
flowchart TD
    save["any doc validate"] --> apply["apply(doc)"]
    apply --> skip{"in patch, migrate, install or setup wizard? doctype has no SLA record? stays_resolved?"}
    skip -->|"yes"| done["return"]
    skip -->|"no"| find["get_active_service_level_agreement_for"]
    find -->|"none"| rm["remove_sla_if_applied: clear SLA, response_by, resolution_by, agreement_status"]
    find -->|"agreement"| proc["process_sla"]
    proc --> hsc["handle_status_change: first response, hold start and stop, resolution timestamps"]
    hsc --> met["update_response_and_resolution_metrics: SLADeadline for response_by and sla_resolution_by"]
    met --> st["update_agreement_status: Failed, First Response Due, Resolution Due, Fulfilled"]
```

1. The cheap exits come first: patch/migrate/install/wizard flags, doctype not in `get_documents_with_active_service_level_agreement()` (the set of `document_type` of *all* Service Level Agreement records, enabled or not, cached under `doctypes_with_active_sla`, and tolerant of missing tables during install), and `stays_resolved` (a document whose previous and current status are both fulfilment statuses and whose SLA, priority and SLA creation time did not change keeps its outcome).
2. `get_active_service_level_agreement_for(doc)` returns nothing when `track_service_level_agreement` is off. Otherwise candidates are enabled agreements for the doctype (matching the document's priority if set) whose validity dates include today, with an optional Python `condition` evaluated by `frappe.safe_eval` against the document; a default agreement (one per doctype) is appended last. Agreements are ordered by specificity of `entity`: the customer, then the customer group and its ancestors, then the territory and its ancestors, then agreements without an entity (`get_sla_entities`). The agreement already on the document is kept while it still matches (`get_selected_or_first`).
3. `process_sla` stamps `service_level_agreement`, default priority and `service_level_agreement_creation`, then `handle_status_change` implements the state table of statuses (open / on hold / fulfilled): first response is set when a document leaves an open status (or on first reply), entering a hold status records `on_hold_since`, leaving it adds to `total_hold_time` and resets resolution metrics, entering a fulfilment status records `sla_resolution_date` and the resolution time.
4. **Deadlines** (`SLADeadline`, line 940): `response_by` and `sla_resolution_by` are the allotted seconds of the priority added to the start time *in working seconds* (`add_working_seconds`: only the agreement's `Service Day` windows count, holidays from the agreement's holiday list are skipped), then moved forward by the working time already spent on hold (measured in the calendar of the SLA the earlier holds were made under) and by the hold that ends with this save. The response deadline stops moving once a first response exists.
5. `update_agreement_status` (line 1115): `Failed` when the response (or, if the SLA applies to resolution, the resolution) was reached after its deadline (`has_missed_deadline`: for an unreached deadline, the time of reference is the hold start or now); else `First Response Due`, `Resolution Due` or `Fulfilled`.

Companion code: `on_communication_update` (hooked on `Communication.on_update`) handles first replies and customer replies: it reverts the status change Frappe's communication code made in the database, flags `on_first_reply` and re-runs the status handling. `fail_overdue_agreements` (hourly) marks documents `Failed` once a deadline passes while not on hold, re-checking each document under a row lock; `check_agreement_status` (daily) disables agreements whose `end_date` passed. `reset_service_level_agreement` (whitelisted, requires `allow_resetting_service_level_agreement`) restarts the SLA clock after leaving a comment. `add_sla_doctypes` puts the doctypes with enabled SLAs into the boot payload.

**Configuring a doctype**: validation limits SLAs to non-single, non-child, non-submittable doctypes outside core modules that have a `status` field, requires response time on every priority (and resolution time not below response time when it applies), a default priority, non-overlapping weekday windows with start before end, a unique default agreement per doctype and a unique agreement per entity. For any doctype other than Issue, creating an agreement adds the SLA fields (`service_level_agreement`, `response_by`, `sla_resolution_by`, `agreement_status`, ...) as Custom Fields (or DocFields for custom doctypes); Issue has them as standard fields.

## Warranty Claim

`WarrantyClaim.validate` requires a customer for non-Guests, only *warns* when the serial number was delivered to a different customer or is still in stock (a serial can change hands without a delivery), blocks cancelling while a non-cancelled Maintenance Visit references it, sets the resolution date when closed (clears it and `resolved_by` when reopened) and computes `warranty_amc_status` on the complaint date: Under Warranty if the warranty expiry is not before the complaint date, else Under AMC / Out of AMC by the AMC expiry, else Out of Warranty. `make_maintenance_visit` maps a claim to a visit unless a fully completed submitted visit already exists.

## Other connections

- `Contact.on_trash` -> `update_issue` clears issue contacts.
- `/issues` is in `standard_portal_menu_items` for the Customer role; `Issue.has_website_permission` governs row access.
- [CRM](crm.md) converts communications to leads; Support converts them to issues (`make_issue_from_communication`).
- Warranty logic crosses to `Maintenance Schedule/Visit` in `erpnext/maintenance` ([Platform and supporting modules](platform-modules.md)).
