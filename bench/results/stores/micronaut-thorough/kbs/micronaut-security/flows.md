---
title: Runtime flows
summary: Sequence diagrams for request authorization through SecurityFilter, username/password login issuing a JWT, and OAuth 2.0 / OIDC authorization-code login.
order: 60
sources:
  - security/src/main/java/io/micronaut/security/filters/SecurityFilter.java
  - security/src/main/java/io/micronaut/security/endpoints/LoginController.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/DefaultOauthController.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/OauthRouteBuilder.java
---

# Runtime flows

## 1. Authorizing a request

```mermaid
sequenceDiagram
    participant c as Client
    participant f as SecurityFilter
    participant af as AuthenticationFetchers
    participant r as SecurityRules
    participant h as Route handler
    c->>f: HTTP request
    f->>af: fetchAuthentication in order (x509, session, token)
    af-->>f: Authentication or empty
    f->>f: store in SecurityContext
    f->>r: check(request, authentication) in order
    alt a rule returns ALLOWED
        f->>h: chain.proceed
        h-->>c: response
    else a rule returns REJECTED
        f-->>c: 401 if unauthenticated, 403 if authenticated (AuthorizationException)
    else no rule decides
        f-->>c: rejected when a route matched or reject-not-found is true
    end
```

The token fetcher reads a token via `TokenResolver` (Authorization Bearer header or cookie) and validates it with the module that supplies the validator (JWT, see [security-jwt](components/security-jwt.md)). Details: [core](components/security-core.md).

## 2. Username/password login returning a JWT

```mermaid
sequenceDiagram
    participant c as Client
    participant lc as LoginController
    participant a as Authenticator
    participant p as AuthenticationProvider
    participant lh as LoginHandler
    c->>lc: POST /login with UsernamePasswordCredentials
    lc->>a: authenticate(request, credentials)
    a->>p: authenticate in precedence order
    p-->>a: AuthenticationResponse
    a-->>lc: first success wins (strategy ANY)
    alt authenticated
        lc->>lh: loginSuccess
        lh-->>c: access and refresh token JSON, or cookies, or session
        Note over lc: publishes LoginSuccessfulEvent
    else failed
        lc->>lh: loginFailed
        lh-->>c: 401
        Note over lc: publishes LoginFailedEvent
    end
```

The application must supply an `AuthenticationProvider`; the library ships only LDAP (`security-ldap`) and OAuth-related ones.

## 3. OAuth 2.0 / OIDC authorization code login

```mermaid
sequenceDiagram
    participant u as Browser
    participant app as App (DefaultOauthController)
    participant idp as OAuth or OIDC provider
    u->>app: GET /oauth/login/{provider}
    app->>app: build authorization request, persist state, nonce, PKCE in cookie or session
    app-->>u: 302 to provider authorization endpoint
    u->>idp: authenticate and consent
    idp-->>u: 302 to /oauth/callback/{provider}
    u->>app: GET or POST /oauth/callback/{provider}
    app->>idp: token request with code
    idp-->>app: tokens
    app->>app: validate state, ID token, map to Authentication
    app-->>u: RedirectingLoginHandler response (cookie or session) and LoginSuccessfulEvent
```

On failure the controller publishes `LoginFailedEvent` and calls `loginHandler.loginFailed`. Whether the userinfo endpoint is also called depends on provider configuration (not traced here).
