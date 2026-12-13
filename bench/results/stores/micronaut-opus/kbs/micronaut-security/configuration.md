---
title: Configuration reference
summary: Map of micronaut.security.* configuration prefixes to the classes that bind them, with defaults that change behaviour (enablement, paths, cookie names, authentication mode).
order: 90
sources:
  - security/src/main/java/io/micronaut/security/config/SecurityConfigurationProperties.java
  - security/src/main/java/io/micronaut/security/endpoints
  - security/src/main/java/io/micronaut/security/token
  - security-jwt/src/main/java/io/micronaut/security/token/jwt
  - security-oauth2/src/main/java/io/micronaut/security/oauth2/configuration/OauthConfigurationProperties.java
  - security-csrf/src/main/java/io/micronaut/security/csrf/CsrfConfigurationProperties.java
---

# Configuration reference

All settings live under `micronaut.security` (`SecurityConfigurationProperties.PREFIX`). This page lists prefixes and the most consequential defaults; the binding class is the authority for every property. The user guide sources in `src/main/docs/guide` document individual features in more depth.

## Global

Bound by `security/src/main/java/io/micronaut/security/config/SecurityConfigurationProperties.java`.

| Property | Default | Effect |
|---|---|---|
| `micronaut.security.enabled` | `true` | Global switch |
| `micronaut.security.authentication` | none | `bearer`, `cookie`, `idtoken` or `session`; selects login/logout handlers. Set it only if the service handles login/logout |
| `micronaut.security.authentication-provider-strategy` | `ANY` | `ANY` or `ALL` providers must authenticate |
| `micronaut.security.reject-not-found` | `true` | Unmatched routes get 401 instead of 404 |
| `micronaut.security.intercept-url-map` | empty | List of `{pattern, http-method, access}` rules |
| `micronaut.security.intercept-url-map-prepend-pattern-with-context-path` | `true` | Prefix patterns with the server context path |
| `micronaut.security.ip-patterns` | `[0.0.0.0]` | Allowed client IPs; wildcard or regex |

## Prefix map

| Prefix | Bound by | Module | Notes |
|---|---|---|---|
| `micronaut.security.filter` | `SecurityFilterConfigurationProperties` | core | `enabled`, `pattern` (default `/**`), static-resource bypass |
| `micronaut.security.basic-auth` | `BasicAuthAuthenticationConfiguration` | core | `enabled` (on unless `false`) |
| `micronaut.security.x509` | `X509ConfigurationProperties` | core | Opt-in: `enabled=true` |
| `micronaut.security.redirect` | `RedirectConfigurationProperties` | core | Login success/failure, logout, unauthorized, forbidden, refresh redirects; prior-to-login |
| `micronaut.security.endpoints.login` | `LoginControllerConfigurationProperties` | core | `enabled`, `path` (`/login`), allowed content types |
| `micronaut.security.endpoints.logout` | `LogoutControllerConfigurationProperties` | core | `enabled`, `path` (`/logout`), `get-allowed` |
| `micronaut.security.endpoints.oauth` | `OauthControllerConfigurationProperties` | core | Refresh endpoint `path` (`/oauth/access_token`), `get-allowed` |
| `micronaut.security.endpoints.introspection` | `IntrospectionConfigurationProperties` | core | `enabled`, `path` (`/token_info`) |
| `micronaut.security.endpoints.keys` | `KeysControllerConfigurationProperties` | jwt | `enabled`, `path` (`/keys`) |
| `micronaut.security.token` | `TokenConfigurationProperties` | core | `enabled`, `roles-name`, `name-key`, `roles-separator` |
| `micronaut.security.token.bearer` | `BearerTokenConfigurationProperties` | core | Header reader settings |
| `micronaut.security.token.cookie` | `TokenCookieConfigurationProperties` | core | Access-token cookie, default name `JWT` |
| `micronaut.security.token.refresh.cookie` | `RefreshTokenCookieConfigurationProperties` | core | Refresh cookie, default name `JWT_REFRESH_TOKEN` |
| `micronaut.security.token.generator.access-token` | `AccessTokenConfigurationProperties` | core | `expiration` |
| `micronaut.security.token.propagation` | `TokenPropagationConfigurationProperties` | core | `enabled` (must be `true`), service/URI patterns, `path` |
| `micronaut.security.token.propagation.header` | `HttpHeaderTokenPropagatorConfigurationProperties` | core | `header-name` (`Authorization`), `prefix` (`Bearer`) |
| `micronaut.security.sessionid-resolver` | `SessionIdResolver` | core | Session id resolution |
| `micronaut.security.token.jwt` | `JwtConfigurationProperties` | jwt | `enabled` |
| `micronaut.security.token.jwt.signatures.secret.<name>` | `SecretSignatureConfiguration` | jwt | HMAC secret and algorithm |
| `micronaut.security.token.jwt.signatures.jwks.<name>` | `JwksSignatureConfigurationProperties` | jwt | Remote JWKS `url`, key type |
| `micronaut.security.token.jwt.signatures.jwks-static.<name>` | `StaticJwksSignatureConfigurationProperties` | jwt | JWKS resource `path` |
| `micronaut.security.token.jwt.signatures.jwks-client` | `JwksClientConfigurationProperties` | jwt | `failure-backoff`, `retrieval-timeout`, `http-client.enabled` |
| `micronaut.security.token.jwt.claims-validators` | `JwtClaimsValidatorConfigurationProperties` | jwt | Issuer, audience, expiration, not-before, subject checks |
| `micronaut.security.token.jwt.generator.refresh-token` | `RefreshTokenConfigurationProperties` | jwt | Signed refresh tokens: `enabled`, `secret`, `jws-algorithm`, `base64` |
| `micronaut.security.token.jwt.nimbus` | `NimbusJsonWebTokenValidatorConfigurationProperties` | jwt | Nimbus validator settings |
| `micronaut.security.oauth2` | `OauthConfigurationProperties` | oauth2 | `login-uri` (`/oauth/login{/provider}`), `callback-uri` (`/oauth/callback{/provider}`), `default-provider` |
| `micronaut.security.oauth2.clients.<name>` | `OauthClientConfigurationProperties` | oauth2 | `client-id`, `client-secret`, scopes, endpoints, `openid.issuer`, `client-credentials`, proxy flags |
| `micronaut.security.oauth2.openid` | `OauthConfigurationProperties.OpenIdConfigurationProperties` | oauth2 | `logout-uri` (`/oauth/logout`), end-session redirect (`/logout`), `claims-validation`, `additional-claims` |
| `micronaut.security.oauth2.state` | `DefaultStateConfiguration` | oauth2 | `persistence` = `cookie` (default) or `session`; cookie `OAUTH2_STATE` |
| `micronaut.security.oauth2.openid.nonce` | `DefaultNonceConfiguration` | oauth2 | Nonce persistence; cookie `OPENID_NONCE` |
| `micronaut.security.oauth2.pkce` | `PkceConfigurationProperties` | oauth2 | PKCE (S256 preferred over plain); cookie `OAUTH2_PKCE` |
| `micronaut.security.oauth2.protected-resource-metadata` | `ProtectedResourceMetadataConfiguration` | oauth2 | RFC 9728 metadata at `/.well-known/oauth-protected-resource` |
| `micronaut.security.session` | `SecuritySessionConfigurationProperties` | session | Session-mode settings |
| `micronaut.security.csrf` | `CsrfConfigurationProperties` | csrf | Header `X-CSRF-TOKEN`, field `csrfToken`, cookie `__Host-csrfToken`, session key `csrfToken` |
| `micronaut.security.csrf.filter` | `CsrfFilterConfigurationProperties` | csrf | `enabled`, `regex-pattern` (`^.*$`), `methods`, `content-types` |
| `micronaut.security.ldap.<name>` | `LdapConfiguration` | ldap | `context`, `context.pool`, `search`, `groups` |
| `micronaut.security.password.argon2` | `Argon2PasswordEncoderConfigurationProperties` | password | Argon2id costs |
| `micronaut.security.html-sanitizer` | `HtmlSanitizerConfigurationProperties` | html-sanitizer | Policy |
| `micronaut.security.reporting-endpoints.<name>` | `ReportingEndpointConfiguration` | reporting | Named Reporting API endpoints |
| `micronaut.security.reporting.filter` | `ReportingEndpointsFilterConfigurationProperties` | reporting | `pattern` |

## Secrets

Client secrets, JWT signing secrets, LDAP manager passwords and similar values are supplied by the host application's configuration (property sources, environment variables, secret managers). The repository only contains test fixtures for them; never copy real values into code or docs.
