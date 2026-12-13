---
title: Runtime flows
summary: Sequence diagrams for securing a request with a bearer JWT, username/password login, OpenID Connect authorization-code login, refresh-token exchange, and outbound token propagation.
order: 80
sources:
  - security/src/main/java/io/micronaut/security/filters/SecurityFilter.java
  - security/src/main/java/io/micronaut/security/token/TokenAuthenticationFetcher.java
  - security/src/main/java/io/micronaut/security/endpoints/LoginController.java
  - security/src/main/java/io/micronaut/security/endpoints/OauthController.java
  - security/src/main/java/io/micronaut/security/token/propagation/TokenPropagationHttpClientFilter.java
  - security-jwt/src/main/java/io/micronaut/security/token/jwt/signature/jwks/DefaultJwkSetFetcher.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/DefaultOauthController.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/client/DefaultOpenIdClient.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/endpoint/authorization/response/DefaultOpenIdAuthorizationResponseHandler.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/client/clientcredentials/propagation/ClientCredentialsHttpClientFilter.java
---

# Runtime flows

All flows run inside a host Micronaut application. Class names refer to the default beans; each can be replaced.

## 1. Authorizing a request carrying a bearer JWT

```mermaid
sequenceDiagram
    participant client as API client
    participant filter as SecurityFilter
    participant fetcher as TokenAuthenticationFetcher
    participant validator as NimbusReactiveJsonWebTokenValidator
    participant jwks as DefaultJwkSetFetcher
    participant idp as JWKS endpoint
    participant rules as SecurityRule beans
    participant ctrl as Application controller
    client->>filter: GET /books with Authorization Bearer token
    filter->>fetcher: fetchAuthentication(request)
    fetcher->>fetcher: TokenResolver finds bearer token
    fetcher->>validator: validateToken(token, request)
    validator->>jwks: fetch(provider, jwks url)
    alt JWK Set not cached and no AOT data
        jwks->>idp: GET jwks url (no redirects)
        idp-->>jwks: JWK Set
    end
    jwks-->>validator: JWKSet
    validator->>validator: verify signature, validate exp nbf iss aud
    validator-->>fetcher: Authentication
    fetcher-->>filter: Authentication and TokenValidatedEvent
    filter->>rules: check(request, authentication) in order
    rules-->>filter: ALLOWED
    filter->>ctrl: chain.proceed(request)
    ctrl-->>client: 200 OK
```

Walkthrough:

- Fetchers run in order (`X509` → session → token → Basic); the first one to produce an `Authentication` wins (`SecurityFilter.java:185-189`).
- Token validators are tried one at a time; the first success stops the search and the token is stored on the security context for later propagation (`TokenAuthenticationFetcher.java:95-111`).
- Concurrent requests share a single in-flight JWKS download; failures trigger a back-off (`DefaultJwkSetFetcher`).
- Rules: `IpPatternsRule` → `SecuredAnnotationRule` → `ConfigurationInterceptUrlMapRule` → `SensitiveEndpointRule`. If none decides, the request is rejected unless it targets no route, `reject-not-found=false` and it cannot be a static resource.
- Rejection produces `AuthorizationException` → 401 without authentication, 403 with authentication (or a redirect if configured).

## 2. Username/password login (`POST /login`)

```mermaid
sequenceDiagram
    participant user as Browser or client
    participant login as LoginController
    participant auth as Authenticator
    participant prov as AuthenticationProvider beans
    participant handler as LoginHandler
    participant events as ApplicationEventPublisher
    user->>login: POST /login username and password
    login->>login: check content type is allowed
    login->>auth: authenticate(request, credentials)
    loop providers in order until one authenticates
        auth->>prov: authenticate
        prov-->>auth: AuthenticationResponse
    end
    auth-->>login: AuthenticationResponse
    alt authenticated
        login->>events: LoginSuccessfulEvent
        login->>handler: loginSuccess(authentication, request)
        handler-->>user: tokens JSON, Set-Cookie JWT, or session redirect
    else failed
        login->>events: LoginFailedEvent
        login->>handler: loginFailed(response, request)
        handler-->>user: 401 or redirect to failure URL
    end
```

The response shape depends on `micronaut.security.authentication`: `bearer` returns a `BearerAccessRefreshToken` JSON body, `cookie` sets the `JWT` (and `JWT_REFRESH_TOKEN`) cookies and redirects, `session` stores the authentication in a fresh session and redirects. Blocking providers (`ExecutorAuthenticationProvider`, `@Blocking`) are subscribed on their executor. If no provider answers, the controller returns 401 (`LoginController.java:123-136`).

## 3. OpenID Connect authorization-code login

```mermaid
sequenceDiagram
    participant browser as Browser
    participant ctrl as DefaultOauthController
    participant oidc as DefaultOpenIdClient
    participant handler as DefaultOpenIdAuthorizationResponseHandler
    participant idp as OpenID provider
    participant login as RedirectingLoginHandler
    browser->>ctrl: GET /oauth/login/okta
    ctrl->>oidc: authorizationRedirect(request)
    oidc-->>browser: 302 to authorization_endpoint with state nonce PKCE challenge, cookies OAUTH2_STATE OPENID_NONCE OAUTH2_PKCE
    browser->>idp: authenticate user
    idp-->>browser: 302 to /oauth/callback/okta with code and state
    browser->>ctrl: GET or POST /oauth/callback/okta
    ctrl->>oidc: onCallback(request)
    oidc->>handler: handle(authorization response)
    handler->>handler: validate state, select OpenIdAuthenticationMapper
    handler->>idp: POST token_endpoint with code and PKCE verifier
    idp-->>handler: access_token id_token refresh_token
    handler->>handler: validate id_token signature via jwks_uri, iss aud nonce exp
    handler-->>ctrl: AuthenticationResponse
    ctrl->>login: loginSuccess(authentication, request)
    login-->>browser: 302 to login success URL with JWT cookie, id token cookie or session
```

Notes:

- Routes are registered at startup by `OauthRouteBuilder` per configured client (`micronaut.security.oauth2.clients.<name>`).
- The provider's discovery document (`{issuer}/.well-known/openid-configuration`) is fetched lazily on first use, or taken from AOT-generated code.
- A provider error in the callback (`error` parameter) raises `AuthorizationErrorResponseException`, handled by `AuthorizationErrorResponseExceptionHandler`.
- If neither a per-client nor an unqualified global `OpenIdAuthenticationMapper` exists, the login fails with `AuthenticationFailed` (`DefaultOpenIdAuthorizationResponseHandler.java:149-153`).
- Logout via `GET /oauth/logout` resolves the provider from the authentication and redirects to the provider's end-session URL.

## 4. Refresh-token exchange (`POST /oauth/access_token`)

```mermaid
sequenceDiagram
    participant client as Client
    participant ctrl as OauthController
    participant val as RefreshTokenValidator
    participant persist as RefreshTokenPersistence
    participant handler as LoginHandler
    client->>ctrl: POST grant_type=refresh_token and refresh_token
    ctrl->>ctrl: check content type and grant_type
    ctrl->>val: validate(refreshToken)
    alt invalid
        ctrl-->>client: 400 invalid_grant
    else valid
        ctrl->>persist: getAuthentication(validated token)
        persist-->>ctrl: Authentication
        ctrl->>handler: loginRefresh(authentication, refreshToken, request)
        handler-->>client: new access token
    end
```

The refresh token can also come from the `JWT_REFRESH_TOKEN` cookie (or the configured refresh cookie name). Missing or unsupported parameters produce `invalid_request` / `unsupported_grant_type` errors (`OauthController.java:187-207`). The endpoint exists only when the application supplies a `RefreshTokenPersistence` bean; `SignedRefreshTokenGenerator` from the JWT module provides the validator.

## 5. Outbound token propagation and client credentials

```mermaid
sequenceDiagram
    participant svc as Application service
    participant http as Micronaut HttpClient
    participant prop as TokenPropagationHttpClientFilter
    participant cc as ClientCredentialsHttpClientFilter
    participant tokenEp as Token endpoint
    participant down as Downstream service
    svc->>http: call downstream service
    http->>prop: request filter
    prop->>prop: copy token validated on current server request into Authorization header
    http->>cc: client filter
    alt client credentials configured for this service
        cc->>tokenEp: client_credentials grant, cached per scope
        tokenEp-->>cc: access_token
        cc->>cc: write Authorization Bearer header
    end
    http->>down: request with token
    down-->>svc: response
```

Token propagation (`micronaut.security.token.propagation.enabled=true`) only acts on requests matching its service/URI patterns, only when the outgoing request has no token yet, and only inside a server request that carried a validated token. Client credentials apply to OAuth clients whose `client-credentials` block is enabled and whose patterns match the outgoing request.
