---
title: Runtime flows
summary: Sequence diagrams for the authorization-code login via Azure AD, token exchange and refresh, approved-client revocation, and the scheduled purge jobs.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/service/SsoLogInService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/service/token/TokenService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppslaunchpadauth/service/UserApprovedClientService.kt
  - helm_deploy/hmpps-launchpad-auth/templates/purge-inactive-users.yaml
---

# Runtime flows

## 1. Authorization-code login

```mermaid
sequenceDiagram
    participant U as User browser
    participant A as Launchpad Auth
    participant DB as PostgreSQL
    participant AZ as Azure AD
    U->>A: GET /v1/oauth2/authorize (client_id, scope, redirect_uri, state, nonce)
    A->>DB: validate client, insert sso_request (id, authorization_code, nonce)
    A-->>U: 302 to Azure authorize (state = sso_request.id, form_post)
    U->>AZ: sign in
    AZ-->>U: auto-post id_token and state
    U->>A: POST /v1/oauth2/callback
    A->>A: check tid, nonce, derive user id from preferred_username
    A->>DB: save userId, upsert user_approved_client
    alt approval needed (not auto_approve, new or changed scopes)
        A-->>U: consent page user_approval.html
        U->>A: POST /v1/oauth2/authorize-client (user_approval)
    end
    A-->>U: 302 to redirect_uri?code=...&state=...
```

Notes (`service/SsoLogInService.kt`):
- Sandbox clients (`client.sandbox`) skip Azure: the user id is set to `launchpad.auth.sandbox-user` immediately.
- Clients with `autoApprove` never show the consent page. Otherwise consent is required when no `user_approved_client` row exists or the stored scopes differ from the client's scopes.
- Declining deletes the `sso_request` and redirects with `error=access_denied`.
- Errors after the redirect URI is known are returned as 302 redirects with `error`/`error_description` (`SsoException`).

## 2. Token exchange and refresh

```mermaid
sequenceDiagram
    participant C as Client app
    participant A as Launchpad Auth
    participant DB as PostgreSQL
    participant HA as HMPPS Auth
    participant P as Prison API
    C->>A: POST /v1/oauth2/token (Basic clientId:secret, grant_type, code or refresh_token)
    A->>DB: load client, verify BCrypt secret and enabled
    A->>DB: find sso_request by authorization_code (or verify refresh JWT)
    A->>HA: client_credentials token (cached)
    A->>P: GET /api/bookings/offenderNo/id
    A->>A: build and sign id, access, refresh JWTs (RS256)
    A->>DB: delete sso_request (code grant only)
    A-->>C: id_token, access_token, refresh_token
```

Notes (`service/token/TokenService.kt`):
- Code grant requires the same `redirect_uri` that was registered/used; the code must belong to the authenticating client.
- Refresh grant verifies signature with the public key, rejects access tokens (no `ati` claim), checks `aud` equals the client id, and that the token's scopes are still approved in `user_approved_client`. Scopes are re-read from the approval row, so changed approvals take effect.
- Access token lifetime comes from `launchpad.auth.access-token-validity-seconds` (3600 default, 600 in dev); `expires_in` is that minus 1.
- Telemetry events are emitted per token issued.

## 3. Listing and revoking approved clients

A client holding a user's access token calls `GET /v1/users/{user-id}/clients` or `DELETE /v1/users/{user-id}/clients/{client-id}`. `TokenAuthentication` verifies signature, expiry, rejects refresh tokens, and `UserApprovedClientController` requires the token `sub` to match the path user and the scope `user.clients.read` / `user.clients.delete`. Revoking is refused for `autoApprove` clients.

## 4. Scheduled purges

```mermaid
sequenceDiagram
    participant K as Kubernetes CronJob
    participant A as hmpps-launchpad-auth service
    participant DB as PostgreSQL
    K->>A: POST /v1/admin/purge-stale-sso-tokens
    A->>DB: delete sso_request older than 10 minutes
    K->>A: POST /v1/admin/purge-inactive-users
    A->>DB: delete all approvals of users whose approvals are all older than 7 years
```

CronJobs run `curl -XPOST http://hmpps-launchpad-auth/v1/admin/...` from the `hmpps-devops-tools` image. The ingress denies `/v1/admin/` externally.
