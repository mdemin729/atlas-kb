---
title: Core module (security, annotations, processor)
summary: How the core `security` module authenticates and authorizes requests - SecurityFilter, fetchers, rules and their order, Authenticator, token resolution, login/logout/refresh endpoints, RunAs, security context - plus annotations and processor modules.
order: 20
sources:
  - security/src/main/java/io/micronaut/security/filters
  - security/src/main/java/io/micronaut/security/rules
  - security/src/main/java/io/micronaut/security/authentication
  - security/src/main/java/io/micronaut/security/token
  - security/src/main/java/io/micronaut/security/endpoints
  - security/src/main/java/io/micronaut/security/context
  - security/src/main/java/io/micronaut/security/config
  - security-annotations/src/main
  - security-processor/src/main/java/io/micronaut/security/processor
---

# Core module (`security`, `security-annotations`, `security-processor`)

## Responsibility

`security` is the foundation every other module extends. It defines the request pipeline, the extension interfaces (`AuthenticationFetcher`, `SecurityRule`, `AuthenticationProvider`, `TokenReader`, `TokenValidator`, `LoginHandler`, `LogoutHandler`), configuration under `micronaut.security.*` (`SecurityConfigurationProperties.PREFIX`) and a few built-in endpoints.

## Package map (`security/src/main/java/io/micronaut/security/`)

| Package | Content |
|---|---|
| `filters` | `SecurityFilter`, `AuthenticationFetcher`, `StaticResourceMatcher`, `StaticResourceAuthenticationBypass` and their defaults |
| `rules` | `SecurityRule`, `SecuredAnnotationRule`, `ConfigurationInterceptUrlMapRule`, `IpPatternsRule`, `SensitiveEndpointRule`, abstract `InterceptUrlMapRule` |
| `authentication` | `Authentication`, `Authenticator`, `provider/` (imperative, reactive and executor provider interfaces), `BasicAuthAuthenticationFetcher`, `RunAsInterceptor`, argument binders for `Authentication`/`Principal` |
| `token` | `reader` (`DefaultTokenResolver`, `HttpHeaderTokenReader`), `bearer`, `cookie`, `TokenAuthenticationFetcher`, `generator`, `claims`, `propagation` (outgoing calls), `refresh`, `validator` (`TokenValidator`, `RefreshTokenValidator`) |
| `endpoints` | `LoginController`, `LogoutController`, `OauthController` (refresh grant), `introspection` |
| `handlers` | `LoginHandler`, `LogoutHandler`, `RedirectingLoginHandler` |
| `config` | `SecurityConfigurationProperties`, redirect configuration, intercept-url-map patterns, `AuthenticationStrategy` |
| `context` | `SecurityContext`, `SecurityContextHolder`, `ServerRequestContextSecurityContextSupplier` |
| `event` | `LoginSuccessfulEvent`, `LoginFailedEvent`, `LogoutEvent`, `TokenValidatedEvent` (token events: `token/event`) |
| `x509`, `audit`, `errors`, `converters`, `session` | X.509 fetcher, `@CreatedBy`/`@UpdatedBy` auditing listener, OAuth error types, type converters, `SessionIdResolver` |

## Request pipeline

`SecurityFilter` is an `HttpServerFilter` with order `ServerFilterPhase.SECURITY.order()`. It is created unless `micronaut.security.filter.enabled=false` and matches `micronaut.security.filter.pattern` (default match-all) (`security/src/main/java/io/micronaut/security/filters/SecurityFilter.java:58`).

```mermaid
flowchart TD
    req["Request"] --> bypass{"static resource<br/>bypass applies?"}
    bypass -->|"yes"| rules
    bypass -->|"no"| fetch["AuthenticationFetchers<br/>one at a time, first non-empty wins"]
    fetch --> ctx["store Authentication in SecurityContext"]
    ctx --> rules["SecurityRules in order<br/>first non-UNKNOWN decides"]
    rules -->|"ALLOWED"| proceed["chain.proceed"]
    rules -->|"REJECTED"| deny["AuthorizationException<br/>401 if anonymous, 403 if authenticated"]
    rules -->|"no decision"| nodec{"route matched,<br/>reject-not-found true,<br/>or possible static resource?"}
    nodec -->|"yes"| deny
    nodec -->|"no"| proceed
```

1. **Static-resource bypass.** When `micronaut.security.filter.static-resource-authentication-bypass` is on (default `false`), `DefaultStaticResourceAuthenticationBypass` skips authentication for GET/HEAD requests that match no route, resolve to a static resource and whose first matching intercept-url-map pattern contains `isAnonymous()` (`security/src/main/java/io/micronaut/security/filters/DefaultStaticResourceAuthenticationBypass.java:54`). The rules still run, with a `null` authentication.
2. **Fetchers.** `Flux.fromIterable(authenticationFetchers).concatMap(...).next()`: fetchers run sequentially in the order Micronaut injects the collection (their `getOrder()`), and the first to emit an `Authentication` wins. Built-in orders: `X509AuthenticationFetcher` `TokenAuthenticationFetcher.ORDER - 200`, `SessionAuthenticationFetcher` (from `security-session`) `-100`, `TokenAuthenticationFetcher` `0`. `BasicAuthAuthenticationFetcher` (active unless its `enabled` is false and an `Authenticator` exists) decodes the `Authorization: Basic` header and authenticates it through `Authenticator`.
3. **Context binding.** Each fetcher and rule runs inside the request's `PropagatedContext` (`inContext`) because reactive work (for example several requests awaiting one remote JWKS fetch) can resume on a thread bound to another request's context. The `Authentication` is stored via `ServerRequestContextSecurityContextSupplier.getSecurityContext(request).withAuthentication(...)`.
4. **Rules.** `Flux.fromIterable(securityRules).concatMap(...)` with `UNKNOWN` filtered out; the first remaining result decides. Lower order runs first:

| Rule | Order | Decides |
|---|---|---|
| `IpPatternsRule` | `SecuredAnnotationRule.ORDER - 100` = -300 | only rejects: `REJECTED` if the remote address matches none of `micronaut.security.ip-patterns` (default `0.0.0.0` = anywhere), otherwise `UNKNOWN` |
| `SecuredAnnotationRule` | `ConfigurationInterceptUrlMapRule.ORDER - 100` = -200 | `@Secured` on the matched method or class |
| `ConfigurationInterceptUrlMapRule` | -100 | `micronaut.security.intercept-url-map` |
| `SensitiveEndpointRule` | 0 | management endpoints (needs `micronaut-management`) |

`InterceptUrlMapRule` (order 0) is the package-private base class of the intercept-url-map rule, not a separate default rule.

5. **Outcome.** `REJECTED` records status 403 (authenticated) or 401 (anonymous) on the security context and raises `AuthorizationException`. `ALLOWED` calls `chain.proceed`. With no decision, the request proceeds only if no route matched, `micronaut.security.reject-not-found` is false and the request cannot be served as a static resource; otherwise it is rejected. The static-resource check uses `StaticResourceMatcher` (`DefaultStaticResourceMatcher` checks both the decoded and raw path against `StaticResourceResolver`). Without a matcher, which only happens with the deprecated constructors, the filter fails closed and rejects every unmatched request regardless of `reject-not-found`.

Built-in access expressions are `SecurityRule.IS_ANONYMOUS` (`isAnonymous()`), `IS_AUTHENTICATED` (`isAuthenticated()`) and `DENY_ALL` (`denyAll()`). `AbstractSecurityRule.getRoles` gives an anonymous caller `[isAnonymous()]` and an authenticated one their roles plus `isAnonymous()` and `isAuthenticated()`.

### Rule details worth knowing

- **`@Secured` rule** only acts on `MethodBasedRouteMatch`. A `@Secured` containing `denyAll()` is rejected outright. An expression value (`EvaluatedAnnotationValue`) is evaluated with the request and authentication bound; an expression that does not evaluate to a boolean (for example `user?.` on an anonymous request) **rejects** instead of deferring to later rules (`security/src/main/java/io/micronaut/security/rules/SecuredAnnotationRule.java:86`).
- **Intercept-url-map matching** (`security/src/main/java/io/micronaut/security/rules/InterceptUrlMapRule.java`): Ant-style patterns, first match wins, with precedence: patterns restricted to the request method, then (for unmatched requests and for HEAD answered by an implicit HEAD route of a `@Get`) patterns restricted to GET, then patterns without a method. The path matched is the raw path with each segment percent-decoded, except segments whose decoding would add a slash or leave a blank segment, which stay encoded so `%2F` cannot dodge a fixed-depth pattern. `ConfigurationInterceptUrlMapRule` also matches the bare context path as `/` and, by default, prepends the server context path to patterns (`interceptUrlMapPrependPatternWithContextPath`).
- **IP patterns** (`security/src/main/java/io/micronaut/security/rules/IpPatternsRule.java`): a pattern made only of hex digits, dots, colons and `*` is an IP wildcard (`192.168.1.*` does not match `192.168.10.5`); any other pattern is a regex that must match the whole address. A missing remote address yields `UNKNOWN`, not rejection.
- **`SensitiveEndpointRule` is a trap by design:** a sensitive management endpoint reached by an authenticated user raises `UnsupportedOperationException` (`NON_REPLACED_SECURITY_ERROR_MESSAGE`) until the application provides a `@Replaces(SensitiveEndpointRule.class)` bean overriding `checkSensitiveAuthenticated`. Anonymous access to a sensitive endpoint is rejected; non-sensitive endpoints are allowed.

## Token authentication

`TokenAuthenticationFetcher` (`@Requires(beans = HttpHostResolver)`) asks `TokenResolver` (`DefaultTokenResolver`) for every token found by any `TokenReader` (bearer header via `HttpHeaderTokenReader`/`BearerTokenReader`, `CookieTokenReader`), and for each token runs the `TokenValidator` beans sequentially in order; the first validator that yields an `Authentication` wins and later (possibly remote) validators never see the token. On success it stores the token on the security context and publishes `TokenValidatedEvent`. The JWT validator and the OAuth 2.0 UserInfo validator are examples; see [security-jwt](security-jwt.md) and [security-oauth2](security-oauth2.md).

## Authenticator

`Authenticator` (`@Singleton`, enabled by `AuthenticatorCondition`) combines all `ReactiveAuthenticationProvider` and imperative `AuthenticationProvider` beans (`security/src/main/java/io/micronaut/security/authentication/Authenticator.java`).

- With only imperative non-blocking providers it loops synchronously. Otherwise every provider is adapted to reactive and sorted by `Ordered` precedence.
- A provider is "blocking" if it is an `ExecutorAuthenticationProvider` (subscribed on the executor named by `getExecutorName()`) or is annotated `@Blocking` on the class or `authenticate` method (subscribed on the `blocking` executor). A missing executor bean falls back to `blocking` with a warning, so blocking providers never run on the event loop.
- Strategy `micronaut.security.authentication-provider-strategy`: `ANY` (default) subscribes sequentially in precedence order, returns the first success and does not subscribe to lower-precedence providers; the highest-precedence success wins even if lower ones would answer faster. `ALL` requires every provider to succeed and returns the first provider's response.
- If every provider fails, the last `AuthenticationException` response is emitted (or the error rethrown).

## Built-in endpoints

All paths and the controllers themselves are configurable; see [interfaces](../interfaces.md).

| Controller | Default path | Conditions and behaviour |
|---|---|---|
| `LoginController` | `/login` (POST) | Needs `LoginHandler`, `Authenticator`, `HttpHostResolver`. Accepts form-urlencoded or JSON `UsernamePasswordCredentials`; other content types get the configured status. Publishes `LoginSuccessfulEvent`/`LoginFailedEvent` and delegates the response to the `LoginHandler`; an empty authenticator result is a 401. |
| `LogoutController` | `/logout` (POST, GET if `get-allowed`) | Needs `LogoutHandler`. Publishes `LogoutEvent` only when an `Authentication` exists, then delegates to the handler. |
| `OauthController` | `/oauth/access_token` | Refresh-token grant. Needs both `RefreshTokenPersistence` and `RefreshTokenValidator` beans, so it is absent by default. POST body needs `grant_type=refresh_token` and `refresh_token`; with no body the refresh token cookie is used. GET is answered 405 unless `get-allowed`. An invalid token raises `OauthErrorResponseException` (`invalid_grant`). |
| `IntrospectionController` | see interfaces | Token introspection in `endpoints/introspection`. |

All four are `@Secured(IS_ANONYMOUS)`.

## Login/logout handlers

Handlers decide what a successful login looks like: `AccessRefreshTokenLoginHandler` (JSON body, `token/bearer`), `TokenCookieLoginHandler`/`CookieLoginHandler` (cookies, `token/cookie`), `SessionLoginHandler` (in `security-session`), `IdTokenLoginHandler` (in `security-oauth2`). Selection is driven by `micronaut.security.authentication` (`AuthenticationMode`: `bearer`, `cookie`, `idtoken`, `session`), for example `TokenCookieLoginHandler` requires the value `cookie`. `TokenCookieLoginHandler` additionally asks every `LoginCookieProvider` bean (such as the CSRF cookie provider in [security-csrf](optional-modules.md)) for a cookie bound to the authenticated user.

## Security context and RunAs

`SecurityContext` holds the authentication, token and rejection status. `ServerRequestContextSecurityContextSupplier` returns the context propagated through `PropagatedContext` if present, otherwise one backed by attributes of the current request (`security/src/main/java/io/micronaut/security/context/ServerRequestContextSecurityContextSupplier.java`). `withAuthentication` and `withRequestAndAuthentication` build propagated contexts so code on any thread can see the right request's identity.

`@RunAs` (from `security-annotations`) is applied by `RunAsInterceptor` (`security/src/main/java/io/micronaut/security/authentication/RunAsInterceptor.java`):

- It builds the run-as `Authentication` from the current one (or from `name` when there is none), applying `name`, `roles` and `attributes`, with `appendRoles`/`appendAttributes` defaulting to true. A blank `name` with no current authentication, blank roles or blank attribute keys raise `ConfigurationException`.
- It is scoped to the annotated method. A synchronous method runs inside the run-as context; a `Publisher` return is wrapped in `RunAsPublisher` so subscribe/request/cancel and signals see the right context; a `CompletionStage` (including Kotlin suspend functions) completes in the caller's context so dependents run as the caller, and cancel or `orTimeout` on the returned future is forwarded to the method's stage.
- A method-level `@RunAs` replaces the class-level one entirely (members are not inherited). It needs Micronaut Core 5.2.26 or later: an expression left unevaluated, or `@RunAs` on both method and class with unreadable metadata, is rejected with a `ConfigurationException` instead of running as a literal.

## security-annotations

`@Secured`, `@RunAs`, `@CreatedBy`, `@UpdatedBy`, and `SecuredEvaluationContextRegistrar` for `@Secured` expression support. A `TypeElementVisitor` is registered in `security-annotations/src/main/resources/META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor`.

## security-processor

Annotation mappers (`JakartaRolesAllowedAnnotationMapper`, `JakartaPermitAllAnnotationMapper`, `JakartaDenyAllAnnotationMapper`, `JakartaRunAsAnnotationMapper`) registered in `META-INF/services/io.micronaut.inject.annotation.AnnotationMapper`. Applications must add it as an annotation processor to use `jakarta.annotation.security.*`.

## Events

Beans may listen to `LoginSuccessfulEvent`, `LoginFailedEvent`, `LogoutEvent`, `TokenValidatedEvent`, `AccessTokenGeneratedEvent` and `RefreshTokenGeneratedEvent` through Micronaut's `ApplicationEventListener`/`ApplicationEventPublisher`.
