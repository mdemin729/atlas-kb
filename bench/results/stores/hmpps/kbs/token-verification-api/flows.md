---
title: Runtime flows
summary: Sequence diagrams for registering access and refresh tokens, verifying a token, revoking a session on logout, and self-revocation.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/resource/TokenResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/service/TokenService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/tokenverification/config/TokenVerificationExceptionHandler.kt
  - README.md
---

# Runtime flows

Every flow starts in Spring Security, which validates the caller's bearer token against the JWKS. Flows that take a JWT in the request body then validate that JWT a second time in `TokenService.validateJwt` (`service/TokenService.kt:59`).

## Token registration (login and token grant)

```mermaid
sequenceDiagram
  participant auth as HMPPS Auth
  participant sec as Spring Security
  participant res as TokenResource
  participant svc as TokenService
  participant redis as Redis
  auth->>sec: POST /token?authJwtId=S with access JWT body
  sec->>sec: validate bearer, require ROLE_AUTH_TOKEN_VERIFICATION
  sec->>res: addToken
  res->>svc: addToken(authJwtId with spaces to plus, jwt)
  svc->>svc: JwtDecoder.decode, read jti and sub
  svc->>redis: save Token(jti, S, sub), TTL 86400s
  auth->>sec: POST /token/refresh?accessJwtId=A with refresh JWT body
  sec->>res: addRefreshToken
  res->>svc: addRefreshToken(A, jwt)
  svc->>redis: findById(A)
  alt access token found
    svc->>redis: save Token(refresh jti, access.authJwtId, sub)
  else not found
    svc-->>res: nothing stored, still 200
  end
```

The refresh token inherits the session id (`authJwtId`) from its access token, so revoking the session also revokes the refresh token. If the access token is missing, for example because its record expired, the refresh token is never registered. Any later verify of that refresh token returns `active: false`.

## Verifying a token

```mermaid
sequenceDiagram
  participant client as Client application
  participant sec as Spring Security
  participant res as TokenResource
  participant svc as TokenService
  participant redis as Redis
  client->>sec: POST /token/verify, Bearer token, optional JWT body
  sec->>res: authenticated request
  res->>svc: verifyToken(body or bearer without Bearer prefix)
  svc->>svc: decode JWT, require jti and sub
  alt JWT invalid or expired
    svc-->>client: 400 ErrorResponse Bad JWT
  else jti or sub missing
    svc-->>client: 400 ErrorResponse Validation failure
  else valid
    svc->>redis: findById(jti)
    svc-->>client: 200 active true if found, otherwise false
  end
```

A `200` alone does not mean the token is valid; the caller has to check `active` (see the operation description in `TokenResource.kt:31`).

## Logout: revoke a whole auth session

```mermaid
sequenceDiagram
  participant auth as HMPPS Auth
  participant res as TokenResource
  participant svc as TokenService
  participant redis as Redis
  auth->>res: DELETE /token?authJwtId=S with ROLE_AUTH_TOKEN_VERIFICATION
  res->>svc: revokeTokens(S)
  svc->>redis: findByAuthJwtId(S) via set token:authJwtId:S
  loop each token
    svc->>redis: delete(token)
  end
```

After this, verifying any access or refresh token from session `S` returns `active: false`. The README's pre-release smoke test exercises this: log in, log out in another tab, and the original tab is bounced back to auth.

## Self-revocation

`DELETE /token/self` needs no role. Spring has already validated the bearer JWT, and `TokenService.revokeToken` deletes the record whose id is that JWT's `jti` (`TokenService.kt:49`). If `jti` is blank the response is a 400.
