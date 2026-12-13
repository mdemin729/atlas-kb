---
title: security-oauth2 module
summary: OAuth 2.0 and OpenID Connect client support - login/callback routes, state/nonce/PKCE persistence, token and userinfo endpoints, client credentials, end session, and protected resource metadata.
order: 40
sources:
  - security-oauth2/build.gradle.kts
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/OauthRouteBuilder.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/routes/DefaultOauthController.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/configuration/OauthConfigurationProperties.java
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/metadata/ProtectedResourceMetadataController.java
---

# security-oauth2 module

Artifact `io.micronaut.security:micronaut-security-oauth2`. `api`-depends on `security`; `security-jwt`, `micronaut-session`, HTTP server/client are `compileOnly`, so OpenID features that need ID-token validation require `security-jwt` on the application classpath, and session-based state persistence requires `micronaut-session`.

## Structure (`security-oauth2/src/main/java/io/micronaut/security/oauth2/`)

| Package | Role |
|---|---|
| `configuration` | `OauthConfigurationProperties` (`micronaut.security.oauth2`), per-client `OauthClientConfigurationProperties` (`micronaut.security.oauth2.clients.<name>`), OpenID sub-config (`.openid`, `.claims-validation`, `.additional-claims`) |
| `client` | `OauthClient` / `OpenIdClient` beans, `clientcredentials` (client-credentials grant and `propagation` of its token to outgoing calls) |
| `routes` | `OauthRouteBuilder`, `OauthController` (interface), `DefaultOauthController`, `EndSessionController` |
| `endpoint.authorization` | Authorization request building and response handling; `state`, `pkce` with persistence in `cookie` or `session` |
| `endpoint.nonce` | OIDC nonce generation and persistence |
| `endpoint.token` | Token endpoint client, response validation |
| `endpoint.userinfo` | Userinfo endpoint client |
| `endpoint.endsession` | RP-initiated logout request/response |
| `grants` | Grant request types |
| `metadata` | `ProtectedResourceMetadataController` |
| `url` | `OauthRouteUrlBuilder` for login and callback URLs |
| `proxy` | Proxy support (details not examined) |

## Dynamic routes

`DefaultOauthController` is declared `@EachBean(OauthClient.class)`, so there is one controller per configured provider. Because paths depend on the provider name, `OauthRouteBuilder` (a `DefaultRouteBuilder`) registers routes programmatically from templates in `OauthConfigurationProperties`:

- login: `/oauth/login{/provider}` (GET)
- callback: `/oauth/callback{/provider}` (GET and POST with `application/x-www-form-urlencoded`)
- logout (end session): `/oauth/logout` default for OpenID config
- the interface is `@Secured(SecurityRule.IS_ANONYMOUS)`.

On callback the controller calls `OauthClient.onCallback`, publishes `LoginSuccessfulEvent` or `LoginFailedEvent`, and delegates to the application's `RedirectingLoginHandler` (cookie or session based).

## Protected resource metadata

`ProtectedResourceMetadataController` serves `GET /.well-known/oauth-protected-resource` and `GET /.well-known/oauth-protected-resource{path:.+}` (RFC 9728 style, since 4.14.0). Config prefix `micronaut.security.oauth2.protected-resource-metadata` (`enabled`, `www-authenticate`).

## Provider discovery

OpenID clients fetch `/.well-known/openid-configuration` relative to the issuer (`DEFAULT_CONFIG_PATH` in `OauthClientConfigurationProperties`) unless `fetch-configuration` is off; `security-aot` can do this at build time.

## Customisation points

Authentication mapping from provider responses to `Authentication` is done by `OpenIdAuthenticationMapper` / `OauthAuthenticationMapper` beans (named per provider) - see the guide `src/main/docs/guide/oauth.adoc`. Not verified in code here.
