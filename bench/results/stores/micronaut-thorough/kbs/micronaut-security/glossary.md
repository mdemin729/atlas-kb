---
title: Glossary
summary: Project-specific terms used in Micronaut Security such as AuthenticationFetcher, SecurityRule, Authenticator, LoginHandler, intercept-url-map, RunAs and reject-not-found.
order: 80
sources:
  - security/src/main/java/io/micronaut/security
  - AGENTS.md
---

# Glossary

| Term | Meaning |
|---|---|
| `Authentication` | Authenticated principal: name plus attributes (roles, claims). Also injectable as a controller parameter. |
| `AuthenticationFetcher` | Bean that extracts an `Authentication` from a request (token, session, X.509 ...). Run in `Ordered` order by `SecurityFilter`. |
| `AuthenticationProvider` / `ReactiveAuthenticationProvider` | Validates credentials (`AuthenticationRequest`) and returns `AuthenticationResponse`. Application-supplied or LDAP. |
| `Authenticator` | Combines all providers under an `AuthenticationStrategy` (default `ANY`). |
| `SecurityRule` | Authorizes a request; returns `ALLOWED`, `REJECTED` or `UNKNOWN`. |
| `SecurityRuleResult` | Enum of rule outcomes. |
| `@Secured` | Annotation with access expressions such as `isAnonymous()`, `isAuthenticated()`, `denyAll()`, or role names. |
| intercept-url-map | Config-based URL pattern rules (`micronaut.security.intercept-url-map`) evaluated by `ConfigurationInterceptUrlMapRule`. |
| `SensitiveEndpointRule` | Rule guarding management endpoints (`health`, `beans`, `loggers` ...); disabled by default until the app replaces its check. |
| `reject-not-found` | `micronaut.security.reject-not-found`; whether unmatched routes are rejected (401/403) rather than 404. |
| `LoginHandler` / `LogoutHandler` | Strategy producing the HTTP response after login/logout (JSON tokens, cookies, session, redirect). |
| `TokenReader` / `TokenResolver` | Extract raw token from header or cookie. |
| `RunAs` | Annotation to execute a method under a different `Authentication`. |
| JWKS | JSON Web Key Set: public keys for verifying JWTs; served at `/keys` and fetched remotely. |
| `OauthClient` / `OpenIdClient` | Configured OAuth 2.0 / OIDC provider client (`micronaut.security.oauth2.clients.<name>`). |
| PKCE, state, nonce | OAuth/OIDC protections persisted in cookie or session between redirect and callback. |
| AOT | Micronaut ahead-of-time optimisation; `security-aot` pre-computes JWKS and OIDC metadata. |
| `micronaut.security.authentication` | Property selecting the authentication mode (e.g. bearer, cookie, session); see `AuthenticationMode`. |
