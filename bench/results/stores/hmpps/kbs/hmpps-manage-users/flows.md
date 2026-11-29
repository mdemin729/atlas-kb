---
title: Runtime flows
summary: Sequence diagrams for sign-in and token verification, viewing a DPS user, the validate-flash-redirect form pattern, CSV downloads with auditing, and submitting a bulk role job.
order: 90
sources:
  - server/middleware/setUpAuthentication.ts
  - server/middleware/setUpCurrentUser.ts
  - server/routes/dpsUser/manage/detailsRouter.ts
  - server/routes/userCommon/userDetailsHandlers.ts
  - server/middleware/route/formMiddleware.ts
  - server/middleware/route/downloadMiddleware.ts
  - server/routes/bulkUserRoles/createRouter.ts
---

# Runtime flows

## 1. Sign-in and per-request verification

```mermaid
sequenceDiagram
  participant b as Browser
  participant app as hmpps-manage-users
  participant auth as HMPPS Auth
  participant tv as token-verification-api
  participant api as hmpps-manage-users-api
  b->>app: GET /manage-roles (no session)
  app-->>b: 302 /sign-in (returnTo saved in session)
  b->>app: GET /sign-in
  app-->>b: 302 HMPPS_AUTH_EXTERNAL_URL/oauth/authorize
  b->>auth: login
  auth-->>b: 302 INGRESS_URL/sign-in/callback?code
  b->>app: GET /sign-in/callback
  app->>auth: POST /oauth/token (Basic client creds)
  auth-->>app: access token, user_name, auth_source
  app-->>b: 302 returnTo
  b->>app: GET /manage-roles
  app->>tv: verifyToken
  tv-->>app: ok
  app->>app: decode JWT into userRoles
  opt authSource is nomis
    app->>api: GET /users/me/caseloads
  end
  app->>api: GET /roles/paged (asUser token)
  app-->>b: 200 HTML
```

- The passport user stored in the session is just `{ token, username, authSource }`.
- Token verification runs on **every** authenticated request. When verification fails, or the session has gone, the user goes back to `/sign-in`, and `returnTo` is kept as a same-origin path.
- If a later API call returns 401 or 403 and no handler catches it, `errorHandler` redirects to `/sign-out`.

## 2. Viewing a DPS user

```mermaid
sequenceDiagram
  participant b as Browser
  participant r as detailsRouter
  participant rr as setupRestrictedRoles
  participant h as userDetailsGetHandler
  participant api as hmpps-manage-users-api
  participant q as Audit SQS
  b->>r: GET /manage-dps-users/JSMITH/details
  r->>r: authRoleGuard MAINTAIN_ACCESS_ROLES or ADMIN
  r->>rr: admin is nomis user
  rr->>api: GET /roles?adminTypes=DPS_ADM, DPS_LSA, IMS_HIDDEN
  rr->>api: GET /prisonusers/ADMIN/details
  rr-->>h: res.locals.restrictedRoles
  h->>q: logPageView VIEW_DPS_USER
  h->>api: POST /prisonusers/JSMITH/email/sync
  h->>api: GET /prisonusers/JSMITH/details
  h->>api: GET /prisonusers/JSMITH/roles
  h->>api: GET /users/JSMITH/email?unverified=true
  h->>api: GET /prisonusers/JSMITH/caseloads
  h->>api: GET /prisonusers/JSMITH/administered-by (LSA only)
  h-->>b: render pages/userDetails
```

- The details, roles, email and caseload calls run in parallel through `Promise.all`. The email sync runs first, inside `getDpsUser`.
- The `administered-by` call happens only when the administrator holds `MAINTAIN_ACCESS_ROLES` without `…_ADMIN` and the target's account type is `GENERAL`.

## 3. Form submission pattern (validate → flash → redirect)

Almost every form in the app uses `validateFormOrRedirect` from `server/middleware/route/formMiddleware.ts`:

```mermaid
sequenceDiagram
  participant b as Browser
  participant v as validateFormOrRedirect
  participant h as Route handler
  participant api as hmpps-manage-users-api
  b->>v: POST form with _csrf
  v->>v: drop _csrf, trim values, flash requestBody
  alt validation errors
    v-->>b: 302 back to form with flashed errors
    b->>h: GET form
    h-->>b: re-render using bodyFromFlash and formErrorsFromFlash
  else valid
    v->>h: next
    h->>h: bodyFromFlash
    h->>api: mutation call
    alt API 400 or 409 mapped to field error
      h-->>b: 302 back to form with flashed error
    else success
      h-->>b: audit event, then 302 or success page
    end
  end
```

- The trimmed values are written back onto `req.body` (commit `42493fe`). Downstream handlers therefore submit exactly the values that were validated.
- The body is always flashed, even when it is valid. Handlers then read their input with `bodyFromFlash(req)` rather than from `req.body`. Keep this in mind when adding a step: reading a flash consumes it.

## 4. CSV download with audit

```mermaid
sequenceDiagram
  participant b as Browser
  participant d as downloadCsv
  participant q as Audit SQS
  participant api as hmpps-manage-users-api
  b->>d: GET /search-with-filter-dps-users/user-download?query
  d->>q: DOWNLOAD_REPORT_ATTEMPT
  alt canDownload false
    d->>q: DOWNLOAD_REPORT_FAILURE
    d-->>b: 403 text/plain
  else allowed
    d->>api: GET /prisonusers/download?query
    alt API error
      d->>q: DOWNLOAD_REPORT_FAILURE
      d-->>b: 500 text/plain
    else ok
      d-->>b: 200 text/csv attachment user-search.csv
    end
  end
```

The same middleware serves the LSA report, the external user search export, the allow list export and the CRS member export. Each passes its own data provider, CSV field list and permission check.

## 5. Submitting a bulk role addition job

```mermaid
sequenceDiagram
  participant b as Browser
  participant c as bulk createRouter
  participant s as BulkUserRolesService
  participant q as Audit SQS
  participant api as hmpps-manage-users-api
  b->>c: POST /change-roles-in-bulk/upload-users (multipart)
  c->>c: multer memory storage, then csrfProtection
  c->>s: countAndValidateUsersCsv
  s-->>c: user count or CsvValidationError
  c->>c: store base64 file in session
  b->>c: POST /change-roles-in-bulk/submit
  c->>q: SUBMIT_BULK_USER_ROLE_ADDITIONS_ATTEMPT
  c->>api: POST /bulk-jobs/user-role-additions (bulkJobDetails + userCsv)
  alt failure
    c->>q: SUBMIT_BULK_USER_ROLE_ADDITIONS_FAILURE
    c-->>b: 302 summary with error
  else success
    c->>c: delete session.bulkUserRolesRequest
    c-->>b: render confirmation
  end
```

How the job runs afterwards (asynchronously, per user, and so on) is the API's business. The UI only reads the status back from `GET /bulk-jobs/user-role-additions` and `GET /bulk-jobs/user-role-additions/{id}`, and downloads the result CSV.
