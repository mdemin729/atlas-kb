---
title: Core module (micronaut-security)
summary: The security filter, security rules, Authenticator and authentication providers, built-in login/logout/refresh/introspection controllers, token readers and propagation, and @Secured/@RunAs.
order: 30
sources:
  - security/src/main/java/io/micronaut/security/filters/SecurityFilter.java
  - security/src/main/java/io/micronaut/security/rules
  - security/src/main/java/io/micronaut/security/authentication/Authenticator.java
  - security/src/main/java/io/micronaut/security/endpoints
  - security/src/main/java/io/micronaut/security/token
  - security/src/main/java/io/micronaut/security/config/SecurityConfigurationProperties.java
  - security-annotations/src/main/java/io/micronaut/security/annotation
---

# Core module (micronaut-security)

`micronaut-security` (`security/`) is the foundation every other module builds on. It depends on `micronaut-security-annotations`, `micronaut-serde-api`, `jakarta.validation-api` and `micronaut-reactor`; HTTP server, HTTP client, websocket, management and data integrations are `compileOnly` and switch on when the host application has them (`security/build.gradle.kts`).

## Package map

| Package (`io.micronaut.security.*`) | Responsibility |
|---|---|
| `filters` | `SecurityFilter`, `AuthenticationFetcher` contract, static-resource bypass/matcher |
| `rules` | `SecurityRule` contract and built-in rules |
| `authentication` | `Authentication`, `Authenticator`, Basic auth, `AuthenticationMode`, argument binders, `RunAsInterceptor`, exception handlers |
| `authentication.provider` | `AuthenticationProvider` (imperative), `ReactiveAuthenticationProvider`, `HttpRequest*` and `Executor*` variants |
| `endpoints`, `endpoints.introspection` | `LoginController`, `LogoutController`, `OauthController` (refresh), `IntrospectionController` |
| `handlers` | `LoginHandler`, `LogoutHandler`, `RedirectingLoginHandler` contracts |
| `token.*` | Token reading (`reader`, `bearer`, `cookie`), validation contracts (`validator`), generation (`generator`, `claims`), rendering (`render`), refresh persistence (`refresh`), propagation (`propagation`), events |
| `context` | `SecurityContext`, `SecurityContextHolder`, `ServerRequestContextSecurityContextSupplier` |
| `config` | `SecurityConfigurationProperties` (`micronaut.security`), intercept URL map, redirect configuration |
| `errors` | OAuth-style error responses (`OauthErrorResponseException`), `PriorToLoginPersistence` |
| `event` | `LoginSuccessfulEvent`, `LoginFailedEvent`, `LogoutEvent`, `TokenValidatedEvent` |
| `x509` | Client-certificate authentication (opt-in) |
| `audit` | `UserAuditingEntityEventListener` populating `@CreatedBy`/`@UpdatedBy` with Micronaut Data |
| `websockets` | `AuthenticationWebSocketStateBinder` |
| `utils` | `SecurityService`/`DefaultSecurityService`, `NoRedirectHttpClientConfiguration`, `HMacUtils` |
| `expressions` | `SecuredEvaluationContext` for `@Secured("#{...}")` expressions |

## SecurityFilter

`SecurityFilter` (`security/src/main/java/io/micronaut/security/filters/SecurityFilter.java`) is an `HttpServerFilter` mapped to `${micronaut.security.filter.pattern:/**}` and ordered at `ServerFilterPhase.SECURITY`. It is disabled with `micronaut.security.filter.enabled=false`.

For each request it:

1. Marks the request (`SecurityFilter.KEY` attribute).
2. Optionally bypasses authentication for static resources when `StaticResourceAuthenticationBypass` is enabled.
3. Runs `AuthenticationFetcher` beans one by one in order and keeps the first `Authentication` emitted.
4. Stores the authentication in the request's security context and evaluates `SecurityRule` beans in order; the first result other than `UNKNOWN` decides.
5. On `REJECTED`, records rejection status 403 (authenticated) or 401 (anonymous) and errors with `AuthorizationException`; on `ALLOWED`, proceeds down the chain.
6. If no rule decides: proceeds only when the request matches no route, `micronaut.security.reject-not-found` is `false`, **and** the `StaticResourceMatcher` says it cannot be a static resource. Otherwise rejects. Without a matcher (deprecated constructors) it fails closed and logs a warning.

`AuthorizationException` is turned into a response by `DefaultAuthorizationExceptionHandler`, which can redirect according to `micronaut.security.redirect.*` (`config/RedirectConfigurationProperties.java`).

### Authentication fetchers

| Fetcher | Order | Activated when |
|---|---|---|
| `X509AuthenticationFetcher` | `-200` | `micronaut.security.x509.enabled=true` (opt-in, `x509/package-info.java`) |
| `SessionAuthenticationFetcher` (session module) | `-100` | `micronaut-security-session` on classpath |
| `TokenAuthenticationFetcher` | `0` | always with HTTP server; uses `TokenResolver` + `TokenValidator` beans |
| `BasicAuthAuthenticationFetcher` | default | `micronaut.security.basic-auth.enabled` not `false` and an `Authenticator` exists |

`TokenAuthenticationFetcher` (`security/src/main/java/io/micronaut/security/token/TokenAuthenticationFetcher.java`) asks the `TokenResolver` for candidate tokens (from `BearerTokenReader` – `Authorization: Bearer`, `CookieTokenReader`/`TokenCookieTokenReader` – cookie `JWT`), then offers each token to `TokenValidator` beans **sequentially**; the first validator that authenticates wins, so remote validators (such as the OpenID userinfo validator) should have the lowest precedence. A successful validation stores the token on the security context (later read by token propagation) and publishes `TokenValidatedEvent`.

### Security rules

Lower order runs first:

| Rule | Order | Decides on |
|---|---|---|
| `IpPatternsRule` | `-300` | `micronaut.security.ip-patterns` (default `0.0.0.0` = anywhere); can only reject |
| `SecuredAnnotationRule` | `-200` | `@Secured` on the matched controller method/class: role lists, `isAnonymous()`, `isAuthenticated()`, `denyAll()`, or `#{...}` expressions |
| `ConfigurationInterceptUrlMapRule` | `-100` | `micronaut.security.intercept-url-map` entries (pattern, optional HTTP method, access list) |
| `SensitiveEndpointRule` | `0` | Micronaut management endpoints flagged sensitive |

Role tokens are defined in `SecurityRule` (`IS_ANONYMOUS = "isAnonymous()"`, `IS_AUTHENTICATED = "isAuthenticated()"`, `DENY_ALL = "denyAll()"`). Roles are extracted from an `Authentication` by the `RolesFinder` bean (`security/src/main/java/io/micronaut/security/token/DefaultRolesFinder.java`). The `security-processor` module maps `jakarta.annotation.security.RolesAllowed/PermitAll/DenyAll` onto `@Secured`.

## Authenticator and authentication providers

`Authenticator` (`security/src/main/java/io/micronaut/security/authentication/Authenticator.java`) collects `ReactiveAuthenticationProvider` and `AuthenticationProvider` beans and evaluates them in `Ordered` precedence. With `micronaut.security.authentication-provider-strategy=ANY` (default) the first provider that authenticates wins and lower-precedence providers are not subscribed. With `ALL` every provider must succeed. Imperative providers that are `ExecutorAuthenticationProvider`s or annotated `@Blocking` are subscribed on their named executor (or `blocking`) so they never block the event loop.

`Authenticator` is used by `LoginController`, `BasicAuthAuthenticationFetcher` and the OAuth 2.0 password grant support. The LDAP module contributes `LdapAuthenticationProvider`.

## Built-in endpoints

| Controller | Default path | Methods | Enabled when | Access |
|---|---|---|---|---|
| `LoginController` | `/login` (`micronaut.security.endpoints.login.path`) | `POST` (form or JSON `UsernamePasswordCredentials`) | `...login.enabled` not false **and** `LoginHandler` + `Authenticator` beans exist | anonymous |
| `LogoutController` | `/logout` | `POST`; `GET` only if `...logout.get-allowed` | `...logout.enabled` not false **and** a `LogoutHandler` exists | anonymous |
| `OauthController` (token refresh) | `/oauth/access_token` | `POST` (`grant_type=refresh_token`); `GET` only if get-allowed (cookie `JWT_REFRESH_TOKEN`) | `RefreshTokenPersistence` and `RefreshTokenValidator` beans exist | anonymous |
| `IntrospectionController` | `/token_info` | `POST` form (`token`), `GET` (introspect current authentication) | `...introspection.enabled` not false | authenticated |

The login flow publishes `LoginSuccessfulEvent`/`LoginFailedEvent` and delegates the response to the active `LoginHandler`. Which `LoginHandler`/`LogoutHandler` exists depends on `micronaut.security.authentication`:

| Mode | Login handler | Logout handler | Module |
|---|---|---|---|
| `bearer` | `AccessRefreshTokenLoginHandler` (JSON `BearerAccessRefreshToken`) | – | core (+ a `TokenGenerator`, e.g. from JWT) |
| `cookie` | `TokenCookieLoginHandler` (cookie `JWT`, refresh cookie `JWT_REFRESH_TOKEN`) | `TokenCookieClearerLogoutHandler` | core |
| `idtoken` | `IdTokenLoginHandler` (stores the OpenID ID token in a cookie) | `TokenCookieClearerLogoutHandler` | oauth2 |
| `session` | `SessionLoginHandler` | `SessionLogoutHandler` | session |

The refresh endpoint validates the refresh token with `RefreshTokenValidator` (e.g. `SignedRefreshTokenGenerator` in the JWT module), then asks the application-supplied `RefreshTokenPersistence` for the `Authentication`; the library does **not** ship a `RefreshTokenPersistence` implementation (applications must provide one to enable refresh). Errors are returned as RFC 6749 error bodies via `OauthErrorResponseException`.

## Token generation and propagation

- `DefaultAccessRefreshTokenGenerator` combines a `TokenGenerator` (access token, expiration `micronaut.security.token.generator.access-token.expiration`) and an optional `RefreshTokenGenerator`, then publishes `AccessTokenGeneratedEvent`/`RefreshTokenGeneratedEvent`. Concrete JWT generators live in the [JWT module](security-jwt.md).
- `TokenPropagationHttpClientFilter` (`security/src/main/java/io/micronaut/security/token/propagation/TokenPropagationHttpClientFilter.java`) is an HTTP client filter enabled by `micronaut.security.token.propagation.enabled=true`. For outgoing requests that match the configured service/URI patterns and carry no token yet, it copies the token validated on the current server request to the outgoing request via `HttpHeaderTokenPropagator` (default header `Authorization`, prefix `Bearer`, `micronaut.security.token.propagation.header.*`).

## @RunAs and the security context

`@RunAs` (`security-annotations/.../RunAs.java`) is an `@Around` advice handled by `RunAsInterceptor`: the annotated method runs with a substitute `Authentication` (name, roles, attributes; roles/attributes appended by default). For reactive, `CompletionStage` and Kotlin suspend return types, only the method body and the publisher's own work run as the substitute; downstream signals are delivered with the caller's authentication. A method-level `@RunAs` fully replaces a class-level one (recent change, v5.5.4).

The current authentication is reachable through `SecurityService` (`utils/DefaultSecurityService.java`), the `Authentication`/`Principal` controller argument binders, or the static `SecurityContextHolder`, which finds its `SecurityContextSupplier` through the service loader because it lives outside the bean context (`security/build.gradle.kts:5-8`).

## Other features

- **Data auditing** – `UserAuditingEntityEventListener` fills `@CreatedBy`/`@UpdatedBy` fields when Micronaut Data is present (`audit/`).
- **X.509** – `X509AuthenticationFetcher` builds an `X509Authentication` from the client certificate when `micronaut.security.x509.enabled=true`.
- **Locale from claims** – `LocaleClaimHttpLocaleResolver` resolves the HTTP locale from a token claim.
- **Session ID resolution** – `SessionIdResolver`/`CompositeSessionIdResolver` (`micronaut.security.sessionid-resolver`), implemented by the session module (`HttpSessionSessionIdResolver`) and the JWT module (`JsonWebTokenIdSessionIdResolver`).

See [Flows](../flows.md) for request-level sequence diagrams and [Configuration](../configuration.md) for property prefixes.
