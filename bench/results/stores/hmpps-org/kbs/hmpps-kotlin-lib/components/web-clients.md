---
title: Web clients and OAuth2 client credentials
summary: WebClient.Builder extension functions (authorised, health, unauthenticated, reactive), the global-principal token cache, username-aware token requests, timeouts and HTTP proxy resolution.
order: 40
sources:
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/HmppsWebClientConfiguration.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/ProxySupport.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/service/GlobalPrincipalOAuth2AuthorizedClientService.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/service/ReactiveGlobalPrincipalOAuth2AuthorizedClientService.kt
  - test-app/src/main/kotlin/uk/gov/justice/digital/hmpps/testapp/config/WebClientConfiguration.kt
  - test-app-reactive/src/main/kotlin/uk/gov/justice/digital/hmpps/testappreactive/config/WebClientConfiguration.kt
  - readme-contents/WebClients.md
  - release-notes/3.x.md
---

# Web clients and OAuth2 client credentials

These helpers let host services call other HMPPS APIs with client-credentials tokens from HMPPS Auth. They cache tokens, apply timeouts and respect corporate HTTP proxies.

## Auto-configured beans

| Bean | Config class | Condition | What it is |
|---|---|---|---|
| `authorizedClientManager` : `OAuth2AuthorizedClientManager` | `HmppsWebClientConfiguration` | servlet, `ClientRegistrationRepository` bean exists, no existing bean | `AuthorizedClientServiceOAuth2AuthorizedClientManager` backed by `GlobalPrincipalOAuth2AuthorizedClientService` |
| `authorizedClientProvider` : `OAuth2AuthorizedClientProvider` | `HmppsWebClientConfiguration` | no existing bean | client-credentials provider with a 30 s read timeout and a 30 s connect timeout |
| `reactiveOAuth2AuthorizedClientManager` | `HmppsReactiveWebClientConfiguration` | reactive, `ReactiveClientRegistrationRepository` exists | `AuthorizedClientServiceReactiveOAuth2AuthorizedClientManager` backed by `ReactiveGlobalPrincipalOAuth2AuthorizedClientService` |
| `reactiveOAuth2AuthorizedClientProvider` | `HmppsReactiveWebClientConfiguration` | no existing bean | built from the injected `WebClient.Builder` with 30 s timeouts |

The `ClientRegistrationRepository` condition means these beans only appear when the host configures at least one `spring.security.oauth2.client.registration.*` entry.

## Why a "global principal" token cache

Spring's default `InMemoryOAuth2AuthorizedClientService` caches tokens per authenticated principal. With `AuthAwareAuthenticationToken`, the principal is the end user's `user_name` when the incoming token has one, so a default setup would fetch a separate client-credentials token for every user session and put extra load on the HMPPS Auth token endpoint. `GlobalPrincipalOAuth2AuthorizedClientService` (`auth/service/GlobalPrincipalOAuth2AuthorizedClientService.kt:24`) ignores the principal and keys its `ConcurrentHashMap` on `(clientRegistrationId, "global-system-principal")`. The result is one token per client registration. The reactive twin does the same with `Mono`.

If the host injects the username into the token request (next section), tokens differ per user and this cache must **not** be used. The README warns about this explicitly.

## Builder extension functions

All are extension functions on `WebClient.Builder` in `HmppsWebClientConfiguration.kt`. The host should pass in the Spring-managed builder so that tracing and codecs configured by Boot are applied.

| Function | Stack | Auth | Default timeout (response / connect) | Line |
|---|---|---|---|---|
| `authorisedWebClient(authorizedClientManager, registrationId, url, timeout, connectionTimeout)` | servlet | OAuth2 via `ServletOAuth2AuthorizedClientExchangeFilterFunction` | 30 s / 30 s | 181 |
| `healthWebClient(url, healthTimeout, connectionTimeout)` | servlet | none | 2 s / 30 s | 199 |
| `unauthenticatedWebClient(url, timeout, connectionTimeout)` | either | none (for public APIs) | 30 s / 30 s | 207 |
| `reactiveAuthorisedWebClient(authorizedClientManager, registrationId, url, timeout, connectionTimeout)` | reactive | OAuth2 via `ServerOAuth2AuthorizedClientExchangeFilterFunction` | 30 s / 30 s | 215 |
| `reactiveHealthWebClient(url, healthTimeout, connectionTimeout)` | reactive | none | 2 s / 30 s | 230 |

Top-level factory functions:

| Function | Purpose |
|---|---|
| `oAuth2AuthorizedClientProvider(timeout, connectionTimeout)` | Builds a servlet client-credentials provider. Hosts use it to change the 30 s token timeout. |
| `WebClient.Builder.reactiveOAuth2AuthorizedClientProvider(timeout, connectionTimeout)` | The reactive equivalent |
| `usernameAwareTokenRequestOAuth2AuthorizedClientManager(repo, service, ...)` | Servlet manager that adds `username=<current principal>` to the token request form |
| `reactiveUsernameAwareTokenRequestOAuth2AuthorizedClientManager(repo, service, ...)` | Reactive version. It adds the username through `usernameInjectingReactiveExchangeFilterFunction()`. |

Example host wiring, from `test-app/src/main/kotlin/uk/gov/justice/digital/hmpps/testapp/config/WebClientConfiguration.kt`:

```kotlin
@Bean
fun prisonApiWebClient(authorizedClientManager: OAuth2AuthorizedClientManager, builder: WebClient.Builder) =
  builder.authorisedWebClient(authorizedClientManager, registrationId = "prison-api", url = prisonApiBaseUri, timeout)
```

### Username-aware tokens: servlet vs reactive

- **Servlet**: `usernameAwareTokenRequestOAuth2AuthorizedClientManager` reads `SecurityContextHolder.getContext().authentication!!.name` **once, when the manager is built**, and fixes that value in the parameters customiser. That is why the test app declares the WebClient that uses it as `@RequestScope`: a new manager is built for each request. Calling it outside an authenticated request throws a `NullPointerException`.
- **Reactive**: the username is read from `ReactiveSecurityContextHolder` for each token request inside an `ExchangeFilterFunction`, and is added only if the body is a `FormInserter` and the name is non-empty. No request scope is needed.

Both require the host to pass an `OAuth2AuthorizedClientService` that caches per principal (for example Spring's default bean), not the global-principal service.

## Spring Security workaround: `ServletRequestResponseNonNullFilterFunction`

Spring Boot 4.1.0 pulled in a Spring Security bug (spring-security#19324) in which the servlet OAuth2 exchange filter fails when no `HttpServletRequest`/`HttpServletResponse` is attached, for example in background threads. `ServletRequestResponseNonNullFilterFunction` (`HmppsWebClientConfiguration.kt:347`) fills both request attributes with empty Tomcat `RequestFacade(null)` / `ResponseFacade(null)` placeholders. `authorisedWebClient` applies it before the OAuth2 filter. Hosts that build their own servlet OAuth2 WebClient must add `.filter(ServletRequestResponseNonNullFilterFunction())` themselves (`release-notes/3.x.md`). It is kept until an upstream fix ships (expected in spring-security 7.1.2 according to the 3.0.1 notes).

## Proxy support

Every client above, including the token clients, is built on `proxyAwareHttpClient(responseTimeout, connectionTimeout)` (`ProxySupport.kt:19`). It is a Reactor Netty `HttpClient` with `responseTimeout` and `CONNECT_TIMEOUT_MILLIS` set. From 3.0.3 the connect timeout also applies when no proxy is configured. Proxy resolution (`resolveProxyConfiguration`, line 37):

1. Environment `HTTPS_PROXY`, then `HTTP_PROXY`. Key lookup is case-insensitive. The value is parsed as a URL (`http://` is added if there is no scheme), and the port defaults to **3128**. An invalid URL throws `IllegalArgumentException`.
2. Otherwise the system properties `https.proxyHost` / `http.proxyHost` with the matching `*.proxyPort` (default 3128).
3. Non-proxy hosts: environment `NO_PROXY` (comma-separated, a leading `.` means any subdomain), otherwise `https.nonProxyHosts` / `http.nonProxyHosts` (pipe-separated, `*` wildcards). Both are converted to an anchored regex for Reactor's `nonProxyHosts`.
4. If none of these is set, no proxy is used.

The proxy type is always `ProxyProvider.Proxy.HTTP`.

## Opting out

All beans are `@ConditionalOnMissingBean`. A host can declare its own manager or provider, or skip the extension functions and use the injected `WebClient.Builder` directly.
