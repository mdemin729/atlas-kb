---
title: Session and CSRF modules
summary: Session-based authentication on Micronaut Session (login/logout handlers, session fetcher) and the CSRF filter with its token generator, repositories (cookie, session) and resolvers (header, form field).
order: 60
sources:
  - security-session/build.gradle.kts
  - security-session/src/main/java/io/micronaut/security/session
  - security-csrf/build.gradle.kts
  - security-csrf/src/main/java/io/micronaut/security/csrf
---

# Session and CSRF modules

Both modules target browser applications that keep the user logged in with a cookie. They are independent: CSRF protection also works without sessions (covered by `test-suite-csrf-no-session`).

## micronaut-security-session

`security-session/` depends on `micronaut-session`, `micronaut-router` and the core module (`security-session/build.gradle.kts`). Configuration root: `micronaut.security.session` (`SecuritySessionConfigurationProperties.java`). Its beans are active when `micronaut.security.authentication=session` (`SessionAuthenticationModeCondition`).

| Class | Role |
|---|---|
| `SessionLoginHandler` | `RedirectingLoginHandler`. On success it **creates a new session and invalidates any pre-existing one** (session fixation defence), stores the `Authentication` under the `SecurityFilter.AUTHENTICATION` key via `SessionPopulator` beans, and redirects to the login-success URL or a URL saved by `PriorToLoginPersistence`. On failure it redirects to the login-failure URL. `loginRefresh` throws `UnsupportedOperationException` – sessions have no refresh tokens. |
| `SessionLogoutHandler` | Removes the `Authentication` from the session, detaches it from the request, deletes it from the `SessionStore` and expires the session id; responds `303 See Other` to the logout URL when redirects are enabled, otherwise `200` (`SessionLogoutHandler.java:96-124`). |
| `SessionAuthenticationFetcher` | Order `TokenAuthenticationFetcher.ORDER - 100`, so it runs before token authentication. Reads the `Session` that `HttpSessionFilter` attached to the request and returns the stored `Authentication`. |
| `SessionPopulator`, `DefaultSessionPopulator` | Extension point for writing extra data into the session at login (the CSRF module contributes `CsrfSessionPopulator`). |
| `HttpSessionSessionIdResolver` | Core `SessionIdResolver` implementation returning the HTTP session id. |

Session storage itself (in-memory, Redis, JDBC, …) is provided by Micronaut Session and is not part of this repository. The OAuth 2.0 module can also store state, nonce and PKCE values in the session (`SessionStatePersistence`, `SessionNoncePersistence`, `SessionPkcePersistence`).

## micronaut-security-csrf

`security-csrf/` depends on the core module; HTTP server and the session module are `compileOnly`. Configuration roots: `micronaut.security.csrf` and `micronaut.security.csrf.filter`.

### Components

```mermaid
flowchart LR
    filter["CsrfFilter<br/>(server request filter)"]
    resolvers["CsrfTokenResolver /<br/>FutureCsrfTokenResolver<br/>header X-CSRF-TOKEN, field csrfToken"]
    validator["RepositoryCsrfTokenValidator"]
    repos["CsrfTokenRepository<br/>Session (order -100)<br/>Cookie __Host-csrfToken (order 0)"]
    generator["DefaultCsrfTokenGenerator<br/>(CsrfHmacTokenGenerator)"]
    loginCookie["CsrfLoginCookieProvider /<br/>CsrfSessionPopulator"]
    filter --> resolvers
    filter --> validator
    validator --> repos
    validator --> generator
    loginCookie --> generator
```

| Package | Contents |
|---|---|
| `filter` | `CsrfFilter`, `CsrfFilterConfiguration(Properties)` |
| `generator` | `CsrfTokenGenerator`, `CsrfHmacTokenGenerator`, `DefaultCsrfTokenGenerator` – tokens are `hmac.randomValue` (Base64 parts joined by `.`), optionally bound to the authenticated user (since 5.5.2) |
| `repository` | `CsrfTokenRepository`, `CookieCsrfTokenRepository`, `CompositeCsrfTokenRepository`, `CsrfLoginCookieProvider` (sets the CSRF cookie on login) |
| `session` | `SessionCsrfTokenRepository`, `CsrfSessionPopulator` (synchronizer-token pattern with sessions) |
| `resolver` | `HttpHeaderCsrfTokenResolver` (`X-CSRF-TOKEN`), `FieldCsrfTokenResolver` (form field `csrfToken`, reads the body asynchronously), `FutureCsrfTokenResolver(Adapter)` |
| `validator` | `CsrfTokenValidator`, `RepositoryCsrfTokenValidator` |

Defaults from `CsrfConfigurationProperties`: header `X-CSRF-TOKEN`, field `csrfToken`, cookie `__Host-csrfToken` (HttpOnly, Secure, path `/`, `SameSite=Strict`, max age = default access-token expiration), session attribute `csrfToken`, 16-byte random value.

### CsrfFilter behaviour

`CsrfFilter` (`security-csrf/src/main/java/io/micronaut/security/csrf/filter/CsrfFilter.java`) is a `@ServerFilter` whose path regex is `micronaut.security.csrf.filter.regex-pattern` (default `^.*$`). It is enabled by default (`micronaut.security.csrf.filter.enabled`) and needs a `CsrfTokenValidator` bean. A request is checked only when:

1. its matched route URI matches the regex,
2. its method is in `methods` (default `POST`, `PUT`, `DELETE`, `PATCH`), and
3. its content type is in `content-types` (default `application/x-www-form-urlencoded`, `multipart/form-data`).

JSON requests are therefore not checked by default. The filter resolves a token with every resolver and passes if **any** resolved token validates against the repositories. Otherwise it answers through the `AuthorizationException` handler (401/403 or redirect, like an authorization failure). A resolver that throws – for example on an unparsable body – counts as a failed validation instead of a server error, and its message is not logged because it may contain the request body; an oversized body is propagated so the client receives the matching status (`CsrfFilter.java:145-180`).

The guide pages under `src/main/docs/guide/csrf/` describe the supported mitigations: double-submit cookie, signed double-submit cookie and synchronizer token pattern.
