---
title: OAuth 2.0 / OpenID Connect module (micronaut-security-oauth2)
summary: The OAuth 2.0 / OIDC client - per-provider login and callback routes, authorization code with state, nonce and PKCE, client credentials, end session, userinfo token validation, protected resource metadata and the .well-known proxy.
order: 50
sources:
  - security-oauth2/build.gradle.kts
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/OauthRouteBuilder.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/DefaultOauthController.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/client/DefaultOpenIdClient.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/client/DefaultOpenIdProviderMetadataFetcher.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/endpoint/authorization/response/DefaultOpenIdAuthorizationResponseHandler.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/client/clientcredentials/propagation/ClientCredentialsHttpClientFilter.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/proxy/WellKnownProxyFilter.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/metadata/ProtectedResourceMetadataController.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/configuration/OauthConfigurationProperties.java
---

# OAuth 2.0 / OpenID Connect module (micronaut-security-oauth2)

`micronaut-security-oauth2` (`security-oauth2/`) turns a Micronaut application into an **OAuth 2.0 client / OpenID Connect relying party** and, optionally, a resource server that validates tokens against a provider. It is not an authorization server. It depends on the [core module](security-core.md) (`api`); the [JWT module](security-jwt.md), Micronaut Session, the HTTP client, Netty HTTP and Jackson are `compileOnly` and activate features when present (`security-oauth2/build.gradle.kts`). Configuration root: `micronaut.security.oauth2` (`security-oauth2/src/main/java/io/micronaut/security/oauth2/configuration/OauthConfigurationProperties.java`).

## Configuration model

Each provider is an `OauthClientConfigurationProperties` bean bound with `@EachProperty("micronaut.security.oauth2.clients")`, i.e. `micronaut.security.oauth2.clients.<name>.*`: `client-id`, `client-secret`, `scopes`, `grant-type`, explicit endpoint blocks (`authorization`, `token`, `introspection`, `revocation`, `end-session`, `user-info`, under `configuration/endpoints/`), an `openid` block with `issuer` and `configuration-path` (default `/.well-known/openid-configuration`), a `client-credentials` block, and flags to proxy `.well-known` documents.

From each enabled configuration the factories create:

| Bean | Created by | Purpose |
|---|---|---|
| `OpenIdProviderMetadata` | `OpenIdProviderMetadataFetcherFactory` / `DefaultOpenIdProviderMetadataFetcher` | Discovery document fetched from `{issuer}{configuration-path}` (or from AOT optimizations) |
| `OpenIdClient` (`DefaultOpenIdClient`) or `OauthClient` (`DefaultOauthClient`) | `OpenIdClientFactory` | Builds authorization redirects and handles callbacks |
| `OauthController` (`DefaultOauthController`) | `@EachBean(OauthClient.class)` | `login` and `callback` actions per client |
| `ClientCredentialsClient` | `ClientCredentialsFactory` | Client credentials grant |
| `UserInfoClientTokenValidator` | `UserInfoClientFactory` | Validates access tokens by calling the userinfo endpoint |

If fetching discovery metadata fails, the metadata bean is disabled with a `DisabledBeanException` (`DefaultOpenIdProviderMetadataFetcher.java:94-104`), which disables the dependent client.

## Dynamic routes

`OauthRouteBuilder` (`security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/OauthRouteBuilder.java`) registers routes at startup for each `OauthController`:

| Route | Default | Notes |
|---|---|---|
| `GET` login | `/oauth/login/{provider}` (`micronaut.security.oauth2.login-uri`, template `/oauth/login{/provider}`) | Also `/oauth/login` for `default-provider` |
| `GET` and `POST` (form) callback | `/oauth/callback/{provider}` (`callback-uri`, template `/oauth/callback{/provider}`) | `POST` supports `response_mode=form_post`; also `/oauth/callback` for the default provider |
| `GET` end session | `/oauth/logout` (`micronaut.security.oauth2.openid.logout-uri`) | Registered once, if any `OpenIdClient` supports end session |

Login and callback routes rely on a `RedirectingLoginHandler`, so `micronaut.security.authentication` must be `cookie`, `idtoken` or `session` for them to exist (`DefaultOauthController` requires `RedirectingLoginHandler`).

## Authorization code flow internals

1. **Redirect** – `DefaultOpenIdClient.authorizationRedirect` creates a `DefaultOpenIdAuthorizationRequest` (scopes, `response_type`, optional `prompt`, `display`, `login_hint`, `id_token_hint`), then `DefaultAuthorizationRedirectHandler` adds `state`, `nonce` and PKCE parameters and responds `302` to the provider's `authorization_endpoint`.
2. **Persistence of transient values** – state, nonce and PKCE verifier are kept between redirect and callback. Persistence defaults to cookies (`OAUTH2_STATE`, `OPENID_NONCE`, `OAUTH2_PKCE`) and can be switched to the HTTP session, e.g. `micronaut.security.oauth2.state.persistence=session` (requires a `SessionStore`).
3. **Callback** – `DefaultOpenIdClient.onCallback` throws `AuthorizationErrorResponseException` when the provider returned `error`; otherwise `DefaultOpenIdAuthorizationResponseHandler` validates `state`, picks the per-client `OpenIdAuthenticationMapper` (or the single unqualified global mapper; with none, the login fails), exchanges the code at the token endpoint via `TokenEndpointClient` (with PKCE verifier and client authentication), validates the ID token (`ReactiveOpenIdTokenResponseValidator`: signature via the provider's JWKS, issuer, audience, nonce, expiry; `IdTokenClaimsValidator`) and maps claims to an `Authentication`.
4. **Login response** – `DefaultOauthController` publishes `LoginSuccessfulEvent`/`LoginFailedEvent` and delegates to the `RedirectingLoginHandler` (cookie JWT, ID token cookie, or session).

For plain OAuth 2.0 providers (no OpenID), `DefaultOauthClient` uses an application-provided `OauthAuthenticationMapper` to turn the token response into a user (for example by calling a provider API), as shown in the GitHub examples in `test-suite-python/src/test/python/micronaut/security/oauth2/docs/github/`.

## Client credentials and outbound propagation

`ClientCredentialsHttpClientFilter` (`security-oauth2/src/main/java/io/micronaut/security/oauth2/client/clientcredentials/propagation/ClientCredentialsHttpClientFilter.java`) is an HTTP client filter on all outgoing requests. For each outgoing request it finds an OAuth client whose `client-credentials` block is enabled and whose service/URI patterns match, obtains an access token from `ClientCredentialsClient.requestToken(scope)` (implementations cache tokens; see `AbstractClientCredentialsClient`) and writes it with a `ClientCredentialsTokenPropagator` (default `Authorization: Bearer`).

## Resource-server helpers

- **Userinfo validation** – `UserInfoClientTokenValidator` is a core `TokenValidator` that sends tokens to the provider's userinfo endpoint (default path `/userinfo`). A JWT whose `iss` does not match the configured issuer is never sent; opaque tokens are sent only when `validateOpaqueTokens` allows it (`endpoint/userinfo/UserInfoClientTokenValidatorConfiguration.java`). It should have the lowest precedence among validators.
- **Protected Resource Metadata** – `ProtectedResourceMetadataController` serves `GET /.well-known/oauth-protected-resource` and `GET /.well-known/oauth-protected-resource{path}` anonymously when a `ProtectedResourceMetadataProvider` bean exists (`micronaut.security.oauth2.protected-resource-metadata.*`).
- **.well-known proxy** – `WellKnownProxyFilter` proxies `GET /.well-known/oauth-authorization-server` and `GET /.well-known/openid-configuration` to the issuer of the first enabled client that sets a proxy flag. It sends a fresh request without the caller's headers, relays only a fixed set of headers (never `Set-Cookie`) of a successful JSON response, and answers `502` on failure (`proxy/WellKnownProxyFilter.java:50-119`). `WellKnownProxySecurityRule` allows these paths.

## End session

`DefaultEndSessionController` handles `/oauth/logout`: it finds the `OpenIdClient` that authenticated the user and redirects (`302`) to its end-session URL. `EndSessionEndpointResolver` picks a provider-specific builder based on the issuer: `OktaEndSessionEndpoint`, `KeycloakEndSessionEndpoint`, `Auth0EndSessionEndpoint`, `AwsCognitoEndSessionEndpoint`, `MicrosoftEndSessionEndpoint` (`endpoint/endsession/request/`), or the standard `end_session_endpoint` from discovery. The post-logout redirect defaults to `/logout` (`OauthConfigurationProperties.java:220`).

## Grants

`grants/` contains request bodies for `authorization_code`, `client_credentials`, `password`, `refresh_token`, and JWT/SAML bearer assertion grants (`AuthorizationCodeGrant`, `ClientCredentialsGrant`, `PasswordGrant`, `RefreshTokenGrant`, `JwtBearerAssertionGrant`, `SamlBearerAssertionGrant`).

## Tested providers

Integration coverage uses Keycloak in Testcontainers (`test-suite-keycloak-docker/src/main/java/io/micronaut/security/oauth2/keycloak/docker/Keycloak.java` uses `quay.io/keycloak/keycloak:26.0.7`) and the `test-suite-aot-authserver` suite.

See [Flows](../flows.md) for the authorization-code sequence diagram.
