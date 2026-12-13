---
title: security-oauth2 module
summary: OAuth 2.0 and OpenID Connect client - dynamic login/callback routes, state/nonce/PKCE persistence, ID token validation, authentication mappers, end session, client credentials, UserInfo validator, well-known proxy.
order: 40
sources:
  - security-oauth2/build.gradle.kts
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/routes
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/client
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/configuration
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/endpoint
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/metadata
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/proxy
---

# security-oauth2 module

Artifact `io.micronaut.security:micronaut-security-oauth2`. It `api`-depends on `security`; `security-jwt`, `micronaut-session` and the HTTP server/client are `compileOnly` (`security-oauth2/build.gradle.kts`). The whole package is switched off by `micronaut.security.oauth2.enabled=false` (`security-oauth2/src/main/java/io/micronaut/security/oauth2/package-info.java`).

OpenID-specific beans are guarded by `@Requires(configuration = "io.micronaut.security.token.jwt")`, so OpenID login, ID token validation, the default OpenID authentication mapper and the end-session package only exist when `security-jwt` is on the classpath. Plain OAuth 2.0 clients work without it.

## Package map (`security-oauth2/src/main/java/io/micronaut/security/oauth2/`)

| Package | Role |
|---|---|
| `configuration` | `OauthConfigurationProperties` (`micronaut.security.oauth2`: `login-uri`, `callback-uri`, `default-provider`, `openid.*`), `OauthClientConfigurationProperties` (`@EachProperty("micronaut.security.oauth2.clients")`, one per provider, with nested `openid` config), `configuration/endpoints` (authorization, token, userinfo, introspection, revocation, end-session endpoint configs) |
| `client` | `DefaultOauthClient`, `DefaultOpenIdClient`, `OpenIdClientFactory`, provider metadata (`DefaultOpenIdProviderMetadata`, `DefaultOpenIdProviderMetadataFetcher`), `JwksUriSignatureFactory`, `IdTokenClaimsValidator` |
| `client.clientcredentials` | `ClientCredentialsFactory`, `ClientCredentialsClient`, and `propagation/` with `ClientCredentialsHttpClientFilter` |
| `routes` | `OauthRouteBuilder`, `OauthController` (interface), `DefaultOauthController`, `EndSessionController`, `DefaultEndSessionController` |
| `endpoint.authorization` | `request/` (authorization request building and redirect), `response/` (callback parsing and handlers), `state/`, `pkce/`, each with `persistence/` |
| `endpoint.nonce` | `DefaultNonceFactory`, `NoncePersistence` (cookie or session) |
| `endpoint.token` | `request/` (`DefaultTokenEndpointClient`, request contexts, password-grant providers), `response/` (token responses, authentication mappers, `IdTokenLoginHandler`), `response/validation/` |
| `endpoint.userinfo` | `UserInfoClientTokenValidator` and its factory |
| `endpoint.endsession` | per-provider end-session requests |
| `grants` | grant request types (authorization code, client credentials, password, refresh token, JWT/SAML bearer assertion) |
| `metadata` | RFC 9728 protected resource metadata |
| `proxy` | `WellKnownProxyFilter`, `WellKnownProxySecurityRule` |
| `url` | `OauthRouteUrlBuilder` for login/callback URLs |

## Clients and routes

```mermaid
flowchart TD
    cfg["OauthClientConfigurationProperties<br/>(one per clients.NAME)"]
    mapper["OauthAuthenticationMapper<br/>(named bean)"]
    oc["DefaultOauthClient"]
    oidc["DefaultOpenIdClient"]
    meta["DefaultOpenIdProviderMetadata"]
    ctrl["DefaultOauthController<br/>(EachBean of OauthClient)"]
    rb["OauthRouteBuilder"]
    cfg --> meta
    cfg --> oidc
    meta --> oidc
    mapper --> oc
    oc --> ctrl
    oidc --> ctrl
    ctrl --> rb
```

- `DefaultOauthClient` is `@EachBean(OauthAuthenticationMapper.class)` and requires `OauthClientCondition` (`security-oauth2/src/main/java/io/micronaut/security/oauth2/client/DefaultOauthClient.java:55`). A plain OAuth 2.0 provider therefore only becomes a client when a mapper bean named after it exists. Its authorization URL must be configured, or `authorizationRedirect` throws `ConfigurationException`.
- `DefaultOpenIdClient` is built by `OpenIdClientFactory.openIdClient` for each `OpenIdClientConfiguration` (`security-oauth2/src/main/java/io/micronaut/security/oauth2/client/OpenIdClientFactory.java:110`). The matching `DefaultOpenIdProviderMetadata` is a `@Context` bean, so discovery happens at startup. The discovery document is fetched from the issuer plus `configuration-path` (default `/.well-known/openid-configuration`) unless `fetch-configuration` is `false`. A failed fetch throws `DisabledBeanException`, which disables that client instead of failing the application (`security-oauth2/src/main/java/io/micronaut/security/oauth2/client/DefaultOpenIdProviderMetadataFetcher.java:98`). Build-time prefetch via `security-aot` is read through `DefaultOpenIdProviderMetadataFetcher.OPTIMIZATIONS`.
- Explicit endpoint settings override discovered metadata (`OpenIdClientFactory.overrideFromConfig`). The announced `issuer` must match the configured one (`IssuerUtils.equivalent`, tolerating only scheme case and a trailing slash). On a mismatch the configured value wins and an error is logged, so a provider cannot get tokens of another issuer accepted by announcing it. Set `openid.issuer-identifier` when the provider issues tokens with a different `iss`.
- `DefaultOauthController` is `@EachBean(OauthClient.class)` and needs a `RedirectingLoginHandler` bean (`security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/DefaultOauthController.java:48`). The `OauthController` interface is `@Secured(IS_ANONYMOUS)`.
- `OauthRouteBuilder` extends `DefaultRouteBuilder` and registers routes programmatically at construction, because paths depend on the provider name (`security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/OauthRouteBuilder.java`):

| Route | Methods | Default path |
|---|---|---|
| login | GET | `/oauth/login{/provider}` (`OauthConfigurationProperties.DEFAULT_LOGIN`) |
| callback | GET, and POST consuming `application/x-www-form-urlencoded` | `/oauth/callback{/provider}` |
| default-provider aliases | same as above | the same templates built without a provider name, only for the client named by `default-provider` |
| end session | GET | `openid.logout-uri`, default `/oauth/logout`; registered once, only if some `OpenIdClient.supportsEndSession()` |

The callback accepts POST because `response_mode=form_post` providers post the code to it.

## Authorization code flow

```mermaid
sequenceDiagram
    participant b as Browser
    participant app as DefaultOauthController
    participant cl as OpenIdClient
    participant idp as Provider
    b->>app: GET /oauth/login/NAME
    app->>cl: authorizationRedirect
    cl->>cl: build state, nonce, PKCE and persist them on the 302
    cl-->>b: 302 to authorization endpoint
    b->>idp: authenticate
    idp-->>b: redirect with code and state
    b->>app: GET or POST /oauth/callback/NAME
    app->>cl: onCallback
    cl->>cl: validate state against persisted state
    cl->>idp: token request with code and PKCE verifier
    cl->>cl: verify ID token signature, claims and nonce
    cl->>cl: map claims to AuthenticationResponse
    app->>app: publish LoginSuccessfulEvent or LoginFailedEvent
    app-->>b: RedirectingLoginHandler response
```

Details that are not obvious from names:

- A callback containing an `error` parameter is turned into `AuthorizationErrorResponseException` (`DefaultOpenIdClient.onCallback` throws it directly, `DefaultOauthClient` returns it as a `Flux.error`). Any other callback goes to `OpenIdAuthorizationResponseHandler.handle`; an empty result becomes `401` (`DefaultOauthController.callback`).
- **State** (`endpoint/authorization/state`): `DefaultStateFactory` stores the originating URI in the state only when the security context's rejection status is 401, so an unauthenticated visit to a protected page returns there after login. The state is persisted by `StatePersistence` (cookie by default, `session` when `micronaut.security.oauth2.state.persistence=session`) and `DefaultStateValidator` compares it with the one in the callback. A missing or different state yields an `AuthenticationFailed("State validation failed: ...")`, not an exception. When no `StateValidator` bean exists (state disabled), validation is skipped.
- **Nonce** (`endpoint/nonce`): persisted in a cookie by default or in the session (`micronaut.security.oauth2.openid.nonce.persistence`). `NonceClaimValidator` is optional; when absent, nonce validation is skipped.
- **PKCE** (`endpoint/authorization/pkce`): enabled by default (`micronaut.security.oauth2.pkce.enabled`). `DefaultPkceFactory` picks the first `PkceGenerator` (S256 or plain) that supports one of the provider's `code_challenge_methods_supported`. With no advertised methods it produces no challenge. The verifier is read back from `PkcePersistence` when the token request is built.
- **ID token validation** (`DefaultReactiveOpenIdTokenResponseValidator`): the token must parse as a signed JWT, and its signature is verified only against the JWKS at the provider's `jwks_uri`, using a `ReactiveJwksSignature` cached per provider name and URI. The application's own JWT signature configurations are deliberately not consulted. Then generic JWT claims validators, `OpenIdClaimsValidator`s (issuer, audience, authorized party; each toggled under `openid.claims-validation`) and the nonce are checked. Any failure yields an empty result and therefore a failed login.
- **Authentication mapping**: `DefaultOpenIdAuthorizationResponseHandler` uses the `OpenIdAuthenticationMapper` named after the provider if there is one, otherwise the unqualified global one; with neither it rejects the login with a warning. `DefaultOpenIdAuthenticationMapper` uses `sub` as username, copies non-standard claims as attributes, adds the `provider` attribute and returns no roles (override `getRoles`). With `micronaut.security.authentication=idtoken` it also stores ID, access and refresh tokens as attributes. When more than one enabled non-client-credentials client exists, or `openid.qualify-username-with-provider=true`, the username becomes `providerName:sub` and `sub` stays available as an attribute.

## Protected resource metadata

`ProtectedResourceMetadataController` serves `GET /.well-known/oauth-protected-resource` and `GET /.well-known/oauth-protected-resource{path:.+}`, both anonymous (`security-oauth2/src/main/java/io/micronaut/security/oauth2/metadata/ProtectedResourceMetadataController.java`). `DefaultProtectedResourceMetadataProvider` builds the document: `resource` is the resolved host (plus the path), `authorization_servers` lists the issuers of OpenID clients that set `protected-resource-metadata`, and the application name is the resource name. It is enabled by default under `micronaut.security.oauth2.protected-resource-metadata.enabled`. `ResourceMetadataWwwAuthenticateChallengeProvider` adds the metadata URL to `WWW-Authenticate` challenges unless `...protected-resource-metadata.www-authenticate=false`.

## Well-known proxy

A client with `proxy-well-known-openid-configuration` or `proxy-well-known-oauth-authorization-server` set, and an OpenID issuer, makes `WellKnownProxyFilter` (a `ProxyHttpClient` user) answer `GET /.well-known/openid-configuration` and `/.well-known/oauth-authorization-server` by fetching the same path from the issuer's origin. `WellKnownProxySecurityRule` allows exactly those proxied GET paths anonymously and returns `UNKNOWN` otherwise. The upstream request is a fresh GET with no incoming headers, cookies or query string. Only a 2xx JSON response is relayed, and only with `Content-Type`, `Content-Length`, `Cache-Control`, `Expires`, `ETag`, `Last-Modified` (plus `X-Content-Type-Options: nosniff`); anything else or any failure becomes `502` (`security-oauth2/src/main/java/io/micronaut/security/oauth2/proxy/WellKnownProxyFilter.java`).

## End session

`DefaultEndSessionController.endSession` resolves the provider from the current `Authentication` (`ProviderResolver`), looks up the named `OpenIdClient` and redirects to its end-session URL. `EndSessionEndpointResolver` picks the request builder by a `EndSessionEndpoint` bean named after the provider, then by `authorization-server` (explicit or inferred from the issuer): Microsoft, Okta or Oracle Cloud, AWS Cognito, Auth0 and Keycloak have built-in implementations; other servers return no end-session support. The post-logout redirect defaults to `/logout` (`openid.end-session.redirect-uri`).

## Client credentials

`ClientCredentialsFactory` creates a `ClientCredentialsClient` per client with `client-credentials` enabled: an OpenID variant when provider metadata exists, otherwise a plain one that requires a configured token endpoint (else `DisabledBeanException`). `ClientCredentialsHttpClientFilter` matches outgoing requests with `OutgoingHttpRequestProcessor`, takes the first client whose `client-credentials` config applies, requests a token for its `scope` and writes it with the client's `ClientCredentialsTokenPropagator` (default: a header). The token request is made on every matching call by this filter; caching is not determined from this code. `security-ojdbc-extensions` reuses `ClientCredentialsClient.of(...)` directly, see [optional modules](optional-modules.md).

## UserInfo token validator

With `micronaut.security.oauth2.userinfo.validator=true` (default `false`), `UserInfoClientTokenValidator` acts as a `TokenValidator` with the lowest precedence (`LOWEST_PRECEDENCE - 100`) so remote validation only sees tokens no local validator accepted. It only sends a token to a provider's UserInfo endpoint when the token can be attributed to it: a JWT whose `iss` matches the provider issuer and no other provider shares that issuer. Opaque tokens, JWTs without `iss` and JWTs of a shared issuer are sent only when `validateOpaqueTokens` is true, or unset and this is the sole UserInfo validator. The resulting `Authentication` always carries `provider=<name>`, and the username is qualified like in the OpenID mapper. A provider name containing `:` fails startup when qualification is on.

## Customisation points

| Extension | How |
|---|---|
| Map provider response to `Authentication` | `OpenIdAuthenticationMapper` / `OauthAuthenticationMapper` bean with `@Named("<provider>")`; see `src/main/docs/guide/oauth.adoc` |
| Custom end-session request | `EndSessionEndpoint` bean named after the provider |
| State/nonce/PKCE storage | `micronaut.security.oauth2.state.persistence`, `...openid.nonce.persistence`, `...pkce.persistence` (`cookie` or `session`; session needs a `SessionStore`) |
| Login result | the application's `RedirectingLoginHandler` (cookie, session or ID-token handler) |

Related: [core module](security-core.md), [JWT module](security-jwt.md) (JWKS fetching and caching reused for ID tokens).
