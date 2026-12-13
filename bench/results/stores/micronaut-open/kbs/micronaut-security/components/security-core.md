---
title: Core module (security, annotations, processor)
summary: How the core `security` module authenticates and authorizes requests - SecurityFilter, fetchers, rules, Authenticator, token readers, login/logout endpoints, events, RunAs - plus annotations and processor modules.
order: 20
sources:
  - security/src/main/java/io/micronaut/security/filters/SecurityFilter.java
  - security/src/main/java/io/micronaut/security/authentication/Authenticator.java
  - security/src/main/java/io/micronaut/security/rules/SecurityRule.java
  - security/src/main/java/io/micronaut/security/token/TokenAuthenticationFetcher.java
  - security/src/main/java/io/micronaut/security/endpoints/LoginController.java
  - security-processor/src/main/java/io/micronaut/security/processor
---

# Core module (`security`, `security-annotations`, `security-processor`)

## Responsibility

`security` is the foundation every other module extends. It defines the request pipeline, the extension interfaces (`AuthenticationFetcher`, `SecurityRule`, `AuthenticationProvider`, `TokenReader`, `LoginHandler`, `LogoutHandler`), configuration under `micronaut.security.*` (`SecurityConfigurationProperties.PREFIX`) and a few built-in endpoints.

## Package map (`security/src/main/java/io/micronaut/security/`)

| Package | Content |
|---|---|
| `filters` | `SecurityFilter`, `AuthenticationFetcher`, static-resource bypass/matcher |
| `rules` | `SecurityRule`, `SecuredAnnotationRule`, `ConfigurationInterceptUrlMapRule`, `IpPatternsRule`, `SensitiveEndpointRule` |
| `authentication` | `Authentication`, `Authenticator`, providers (`provider/`), basic auth, `RunAsInterceptor`, binders for `Authentication`/`Principal` parameters |
| `token` | Token reading (`reader`, `bearer`, `cookie`), `TokenAuthenticationFetcher`, claim generation, access/refresh token generators, propagation to outgoing HTTP calls (`propagation`), `refresh` |
| `endpoints` | `LoginController`, `LogoutController`, `OauthController` (refresh), `introspection` |
| `handlers` | `LoginHandler`, `LogoutHandler`, `RedirectingLoginHandler` |
| `config` | `SecurityConfiguration`, redirect configuration, intercept-url-map |
| `context` | `SecurityContext`, `SecurityContextHolder` (loaded via service loader), `ServerRequestContextSecurityContextSupplier` |
| `event` | `LoginSuccessfulEvent`, `LoginFailedEvent`, `LogoutEvent`, `TokenValidatedEvent` |
| `x509`, `audit`, `errors`, `converters`, `session` | X.509 fetcher, `@CreatedBy`/`@UpdatedBy` auditing listener, OAuth error types, type converters, `SessionIdResolver` |

## Request pipeline

`SecurityFilter` is a `HttpServerFilter` ordered at `ServerFilterPhase.SECURITY`, enabled unless `micronaut.security.filter.enabled=false`, and matching `micronaut.security.filter.pattern` (default match-all).

1. Optionally bypass for static resources (`StaticResourceAuthenticationBypass`).
2. Run `AuthenticationFetcher`s sequentially, ordered by `getOrder()`: `X509AuthenticationFetcher` (`TokenAuthenticationFetcher.ORDER - 200`), `SessionAuthenticationFetcher` (`-100`, from `security-session`), then `TokenAuthenticationFetcher` (`0`). First non-empty result wins.
3. Store the `Authentication` in the request-scoped `SecurityContext`.
4. Run `SecurityRule`s in order; the first non-`UNKNOWN` result decides. Default order: `IpPatternsRule` (`SecuredAnnotationRule.ORDER - 100`), `SecuredAnnotationRule` (`ConfigurationInterceptUrlMapRule.ORDER - 100` = -200), `ConfigurationInterceptUrlMapRule` (-100), `SensitiveEndpointRule` (0), `InterceptUrlMapRule` (0). Lower order runs first.
5. `REJECTED` → `AuthorizationException` (401 if unauthenticated, 403 if authenticated; the status is recorded on the security context). `ALLOWED` → `chain.proceed`. No decision → reject when a route matched or `reject-not-found` is true; otherwise proceed.

Built-in access expressions are `SecurityRule.IS_ANONYMOUS` (`isAnonymous()`), `IS_AUTHENTICATED` (`isAuthenticated()`) and `DENY_ALL` (`denyAll()`).

`TokenAuthenticationFetcher` uses `TokenResolver` (readers: `BearerTokenReader`/`HttpHeaderTokenReader`, `CookieTokenReader`) and a `TokenAuthenticationFactory`/validator provided by another module (e.g. JWT) – see [security-jwt](security-jwt.md).

## Authenticator

`Authenticator` (`@Singleton`, conditional via `AuthenticatorCondition`) combines all `ReactiveAuthenticationProvider` and `AuthenticationProvider` beans. Default strategy `AuthenticationStrategy.ANY`: providers are tried one at a time in `Ordered` precedence; the first success wins and lower-precedence providers are not subscribed. Blocking imperative providers are moved to an executor.

## Built-in endpoints

All paths are configurable; see [interfaces](../interfaces.md) for the table. `LoginController` needs a `LoginHandler`, `Authenticator` and host resolvers. `OauthController` (refresh-token grant) needs `RefreshTokenPersistence` and `RefreshTokenValidator` beans and is **not** active by default without them. `LogoutController` needs a `LogoutHandler`.

## Login/logout handlers

Handlers decide what a successful login looks like: `AccessRefreshTokenLoginHandler` (JSON body), `TokenCookieLoginHandler`/`CookieLoginHandler` (cookies), `SessionLoginHandler` (in `security-session`). Selection is driven by `micronaut.security.authentication` (`AuthenticationMode`, with `AuthenticationModeCondition`s such as `CookieBasedAuthenticationModeCondition`).

## RunAs

`@RunAs` (from `security-annotations`) is applied through `RunAsInterceptor`/`RunAsPublisher`. Recent commits (`#95`, `#96`) scope it to the annotated method for async return types and make method-level `@RunAs` replace class-level.

## security-annotations

`@Secured`, `@RunAs`, `@CreatedBy`, `@UpdatedBy`, and `SecuredEvaluationContextRegistrar` for expression support. Registered through `META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor`.

## security-processor

Annotation mappers (`JakartaRolesAllowedAnnotationMapper`, `JakartaPermitAllAnnotationMapper`, `JakartaDenyAllAnnotationMapper`, `JakartaRunAsAnnotationMapper`) registered in `META-INF/services/io.micronaut.inject.annotation.AnnotationMapper`. Applications must add it as an annotation processor to use `jakarta.annotation.security.*`; `security-oauth2` and tests do so in their build files.

## Events

Beans may listen to `LoginSuccessfulEvent`, `LoginFailedEvent`, `LogoutEvent`, `TokenValidatedEvent`, `AccessTokenGeneratedEvent` and `RefreshTokenGeneratedEvent` through Micronaut's `ApplicationEventPublisher`.
