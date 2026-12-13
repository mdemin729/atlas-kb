---
title: Glossary
summary: Definitions of Micronaut Security terms such as AuthenticationFetcher, SecurityRule, authentication mode, RunAs, JWKS, PKCE, state, nonce, end session and token propagation.
order: 110
sources:
  - security/src/main/java/io/micronaut/security
  - security-jwt/src/main/java/io/micronaut/security/token/jwt
  - security-oauth2/src/main/java/io/micronaut/security/oauth2
---

# Glossary

| Term | Meaning in this repository |
|---|---|
| `Authentication` | The authenticated principal: name, roles and attributes. Stored in the request's security context by `SecurityFilter` (`security/.../authentication/Authentication.java`). |
| `AuthenticationFetcher` | Bean that tries to derive an `Authentication` from a request (token, session, Basic header, X.509 certificate). The first one to emit wins. |
| `AuthenticationProvider` / `ReactiveAuthenticationProvider` | Bean that checks credentials (username/password) and returns an `AuthenticationResponse`. Driven by `Authenticator`. |
| `ExecutorAuthenticationProvider` | Imperative provider that names the executor it must run on (e.g. LDAP on `io`), keeping blocking work off the event loop. |
| Authentication mode | `micronaut.security.authentication` = `bearer`, `cookie`, `idtoken` or `session` (`AuthenticationMode`); decides which login/logout handlers exist. |
| Authentication provider strategy | `ANY` (first success wins) or `ALL` (every provider must succeed). |
| `SecurityRule` | Bean returning `ALLOWED`, `REJECTED` or `UNKNOWN` for a request; the first non-`UNKNOWN` result decides. |
| `@Secured` | Annotation listing roles or `isAnonymous()`, `isAuthenticated()`, `denyAll()`, or a `#{...}` expression; evaluated by `SecuredAnnotationRule`. |
| Intercept URL map | Configuration-based access rules (`micronaut.security.intercept-url-map`) evaluated by `ConfigurationInterceptUrlMapRule`. |
| Reject not found | `micronaut.security.reject-not-found`: whether requests to unknown routes get 401 (default) instead of 404. |
| `@RunAs` | Executes a method with a substitute `Authentication` (name, roles, attributes). |
| `SecurityContextHolder` | Static access to the current security context for code outside the bean context (e.g. the Oracle JDBC provider). |
| `LoginHandler` / `RedirectingLoginHandler` | Turns a successful/failed login into an HTTP response (tokens JSON, cookies, session + redirect). Redirecting variants are required by OAuth routes. |
| `RefreshTokenPersistence` | Application-supplied store mapping refresh tokens to authentications; enables `/oauth/access_token`. |
| Token propagation | Copying the token validated on the incoming request to outgoing HTTP client requests (`TokenPropagationHttpClientFilter`). |
| JWT / JWS / JWE | JSON Web Token; signed (JWS) or encrypted (JWE). Implemented with Nimbus JOSE+JWT. |
| JWK / JWKS | JSON Web Key / Key Set; public keys used to verify signatures, fetched from a `jwks_uri` or served by `/keys`. |
| `JwkProvider` | Bean exposing the application's public JWKs through `KeysController`. |
| OpenID provider metadata | The discovery document at `{issuer}/.well-known/openid-configuration` (`OpenIdProviderMetadata`). |
| `OauthClient` / `OpenIdClient` | Per-provider client built from `micronaut.security.oauth2.clients.<name>`. |
| `OpenIdAuthenticationMapper` / `OauthAuthenticationMapper` | Map an ID token / token response to an `Authentication`; per-client (named) or global (unqualified). |
| State | Random value round-tripped through the authorization redirect to defend against CSRF on the callback (cookie `OAUTH2_STATE` or session). |
| Nonce | Value bound into the ID token to prevent replay (cookie `OPENID_NONCE` or session). |
| PKCE | Proof Key for Code Exchange; code verifier/challenge (S256 preferred, plain fallback), cookie `OAUTH2_PKCE` or session. |
| End session | OpenID logout at the provider; `/oauth/logout` redirects to a provider-specific end-session URL (Okta, Keycloak, Auth0, Cognito, Microsoft, or discovery). |
| Client credentials | OAuth 2.0 grant for service-to-service tokens; applied automatically by `ClientCredentialsHttpClientFilter`. |
| Userinfo validation | Validating an access token by calling the provider's userinfo endpoint (`UserInfoClientTokenValidator`). |
| Protected resource metadata | RFC 9728 document served at `/.well-known/oauth-protected-resource`. |
| CSRF token | `hmac.random` value checked by `CsrfFilter` against a cookie (`__Host-csrfToken`) or session repository. |
| AOT optimization | Build-time precomputation via Micronaut AOT (`micronaut.security.jwks`, `micronaut.security.openid-configuration`). |
| TCK | Technology Compatibility Kit; `micronaut-security-password-tck` and `test-suite-jwt-tck`. |
