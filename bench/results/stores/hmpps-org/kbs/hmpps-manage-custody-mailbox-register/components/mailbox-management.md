---
title: Mailbox management
summary: The three CRUD areas (LDU mailboxes, OMU mailboxes, probation teams), their routes, role requirements, validation rules and API calls.
order: 30
sources:
  - server/routes/index.ts
  - server/routes/localDeliveryUnitMailboxes/controller.ts
  - server/routes/offenderManagementUnitMailboxes/controller.ts
  - server/routes/probationTeams/controller.ts
  - server/data/mailboxes/mailboxRegisterApiClient.ts
  - server/services/mailboxRegisterService.ts
---
# Mailbox management

Three resource families share an identical route shape, defined in `server/routes/index.ts`. Each has a controller folder under `server/routes/` and templates under `server/views/pages/`.

## Routes and roles

Role groups: **admin** = `MOIC_ADMIN`, `SUPPORT`; see [auth](auth-and-access.md).

| Resource | Base path | List (GET) | new/create/edit/update/delete |
|---|---|---|---|
| Local Delivery Unit (LDU) mailboxes | `/local-delivery-unit-mailboxes` | PRISON or admin | admin |
| Offender Management Unit (OMU) mailboxes | `/offender-management-unit-mailboxes` | PROBATION or admin | admin |
| Probation teams | `/probation-teams` | PRISON or admin | admin |

Per resource: `GET /`, `GET /new`, `POST /`, `GET /:id/edit`, `POST /:id` (update, form posts), `GET /:id/delete` (confirmation), `DELETE /:id` (via `method-override` `_method`). `GET /` on the site root renders the home page (`server/routes/home/controller.ts`). The list role pairing (LDUs shown to prison users, OMUs to probation users) is as coded; the reason is not documented.

## Validation (`express-validator`)

| Resource | Fields and rules |
|---|---|
| LDU | `name` required; `emailAddress` valid email; `country` in England/Wales; `unitCode` alphanumeric required; `areaCode` optional |
| OMU | `name`; `emailAddress`; `prisonCode` required; `role` in `CVL`, `HDC` |
| Probation team | `teamCode`; `emailAddress`; `localDeliveryUnitMailboxId` required |

On failure `validatedRequest` (`server/services/validation.ts`) redirects back to the form with errors and the submitted values.

## Backend calls

`MailboxRegisterApiClient` (extends `RestClient` from `@ministryofjustice/hmpps-rest-client`) calls:

| Operation | Method and path |
|---|---|
| LDU | `GET/POST /local-delivery-unit-mailboxes`, `GET/PUT/DELETE /local-delivery-unit-mailboxes/{id}` |
| OMU | `GET/POST /offender-management-unit-mailboxes`, `GET/PUT/DELETE /offender-management-unit-mailboxes/{id}` |
| Probation teams | `GET/POST /probation-teams`, `GET/PUT/DELETE /probation-teams/{id}` |
| Prison names | `GET /prison-codes` (returns `{ prisons: Record<code,name> }`) |

## Non-obvious behaviour

- `deleteOffenderManagementUnitMailbox` does **not** pass `asUser(this.token)` (`mailboxRegisterApiClient.ts:109`), unlike the other calls, so that request has no user token attached. Possible bug; not confirmed.
- Only LDU deletion handles an API 400 (`error.data.errors.error` flashed); OMU and probation team deletes let errors propagate to the error handler.
- Probation teams reference an LDU mailbox: forms are populated from `listLocalDeliveryUnitMailboxes`, and `edit` preselects `probationTeam.localDeliveryUnitMailbox.id`.
- OMU forms are populated with prison names from `/prison-codes` via `prisonCodeOptions` (`server/routes/offenderManagementUnitMailboxes/prisons.ts`).
- Request/response types come from an OpenAPI-generated import (`server/@types/mailboxRegisterApiImport/index.d.ts`) re-exported in `server/@types/mailboxRegisterApiClientTypes.ts`; `PrisonCodesResult` is hand-written.
