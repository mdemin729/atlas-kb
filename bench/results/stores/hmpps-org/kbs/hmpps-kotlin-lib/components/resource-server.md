---
title: Resource server and authentication
summary: The default JWT resource-server SecurityFilterChain, the ResourceServerConfigurationCustomizer DSL, AuthAwareTokenConverter claim mapping and the HmppsAuthenticationHolder helpers (servlet and reactive).
order: 30
sources:
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/HmppsResourceServerConfiguration.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/AuthAwareTokenConverter.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/HmppsAuthenticationHolder.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/HmppsReactiveAuthenticationHolder.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/dsl/ResourceServerConfigurationCustomizerDsl.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/dsl/UnauthorizedRequestPathsCustomizerDsl.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/dsl/AnyRequestRoleCustomizerDsl.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/dsl/SecurityMatcherCustomizerDsl.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/dsl/Oauth2CustomizerDsl.kt
  - readme-contents/SpringResourceServer.md
  - readme-contents/AuthenticationHolders.md
---

# Resource server and authentication

This part of the library turns a host Spring Boot application into an OAuth2 resource server that accepts HMPPS Auth JWTs. It exposes the caller's identity through an HMPPS-specific authentication token.

## Default security filter chain

`HmppsResourceServerConfiguration` (servlet, `hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/HmppsResourceServerConfiguration.kt:36`) and `HmppsReactiveResourceServerConfiguration` (reactive, same file line 80) each declare one filter chain bean, `hmppsSecurityFilterChain` and `hmppsSecurityWebFilterChain` respectively. Each is `@ConditionalOnMissingFilterBean`, so a host that declares any `SecurityFilterChain` / `SecurityWebFilterChain` replaces the default completely.

| Setting | Servlet | Reactive |
|---|---|---|
| Method security | `@EnableMethodSecurity(prePostEnabled = true, proxyTargetClass = true)` | `@EnableReactiveMethodSecurity(useAuthorizationManager = false)` |
| CSRF | disabled | disabled |
| Frame options | `sameOrigin = true` | not set |
| Session management | `sessionManagement { SessionCreationPolicy.STATELESS }` (see note below) | not applicable |
| Security matcher | only if `securityMatcher.paths` is non-empty | `ServerWebExchangeMatchers.pathMatchers(...)` if non-empty |
| Unauthenticated paths | `permitAll` for each configured path | same |
| Any other request | `hasRole(defaultRole)` if set, otherwise `authenticated` | same with `anyExchange` |
| JWT converter | `oauth2Customizer.tokenConverter` (default `AuthAwareTokenConverter`) | `oauth2Customizer.reactiveTokenConverter` (default `AuthAwareReactiveTokenConverter`) |

> Note: the servlet `sessionManagement` block only evaluates `SessionCreationPolicy.STATELESS`. It does not assign `sessionCreationPolicy = ...`, so on reading the code it does not appear to change Spring's default policy. No test in the repository checks this.

### Default unauthenticated paths

`UnauthorizedRequestPathsCustomizerBuilder.defaultUnauthorizedRequestPaths()` (`.../auth/dsl/UnauthorizedRequestPathsCustomizerDsl.kt:55`):

`/webjars/**`, `/favicon.ico`, `/csrf`, `/health/**`, `/info`, `/h2-console/**`, `/v3/api-docs/**`, `/swagger-ui/**`, `/swagger-ui.html`

### JWT decoder

The servlet configuration declares `locallyCachedJwtDecoder` (`@ConditionalOnMissingBean`). It is a `NimbusJwtDecoder` built from the **required** property `spring.security.oauth2.resourceserver.jwt.jwk-set-uri`, with the JWK set cached in a `ConcurrentMapCache("jwks")`. The reactive configuration does not declare a decoder, so it relies on Spring Boot's own reactive resource-server auto-configuration. In tests, `JwtAuthorisationHelper` replaces both decoders with `@Primary` beans (see [Test support](test-support.md)).

## Customisation DSL

Host applications customise the default chain by declaring a `ResourceServerConfigurationCustomizer` bean. If they do not, the configuration registers an empty one (`ResourceServerConfigurationCustomizer {}`).

```kotlin
@Bean
fun resourceServerCustomizer() = ResourceServerConfigurationCustomizer {
  unauthorizedRequestPaths { addPaths = setOf("/unprotected/auth/token") }
  anyRequestRole { defaultRole = "MY_ROLE" }
}
```
(The first line of the block is from `test-app/src/main/kotlin/uk/gov/justice/digital/hmpps/testapp/config/ResourceServerConfiguration.kt`.)

| Sub-DSL | Properties | Effect | File |
|---|---|---|---|
| `securityMatcher { }` | `paths: List<String>` | Restricts the chain to these paths. The default is empty, which means all paths. | `auth/dsl/SecurityMatcherCustomizerDsl.kt` |
| `unauthorizedRequestPaths { }` | `addPaths: Set<String>`, `includeDefaults: Boolean = true` | Adds `permitAll` paths, optionally dropping the defaults | `auth/dsl/UnauthorizedRequestPathsCustomizerDsl.kt` |
| `anyRequestRole { }` | `defaultRole: String?` | Requires this role for any request that is not otherwise matched. It does not override `@PreAuthorize`. | `auth/dsl/AnyRequestRoleCustomizerDsl.kt` |
| `authorizeHttpRequests { }` | Spring's `AuthorizeHttpRequestsDsl` | Replaces the whole servlet authorisation block | `auth/dsl/AuthorizeHttpRequestsCustomizerDsl.kt` |
| `authorizeExchange { }` | Spring's `AuthorizeExchangeDsl` | Replaces the whole reactive authorisation block | `auth/dsl/AuthorizeExchangeCustomizerDsl.kt` |
| `oauth2 { }` | `tokenConverter`, `reactiveTokenConverter` | Replaces the JWT to authentication converter | `auth/dsl/Oauth2CustomizerDsl.kt` |

### Validation rules

`ResourceServerConfigurationCustomizerBuilder.validate()` (`auth/dsl/ResourceServerConfigurationCustomizerDsl.kt:136`) throws `IllegalStateException` at bean creation, which makes the application fail at startup, if:

- `authorizeHttpRequests` is combined with `unauthorizedRequestPaths` or `anyRequestRole`
- `authorizeExchange` is combined with `unauthorizedRequestPaths` or `anyRequestRole`
- both `authorizeHttpRequests` and `authorizeExchange` are set

### Multiple filter chains with `securityMatcher`

Once a `securityMatcher` is used, the host must define its own filter chain beans. They can reuse the library's builder by calling `HmppsResourceServerConfiguration().hmppsSecurityFilterChain(http, customizer)`, with `@Order` so that the more specific chain runs first. The KDoc in `SecurityMatcherCustomizerDsl.kt:24-56` has the full pattern, and `test-app/.../resource/SecurityMatcherResource.kt` together with `SecurityMatcherTest` demonstrate it.

## Token conversion (`AuthAwareTokenConverter`)

`AuthAwareTokenConverter.kt` maps HMPPS Auth JWT claims onto `AuthAwareAuthenticationToken`, a subclass of `JwtAuthenticationToken`:

| Claim | Field | Notes |
|---|---|---|
| `client_id` | `clientId` | Cast as a non-null `String`. A token without it fails conversion. |
| `user_name` | `userName` | Optional |
| `auth_source` | `authSource` | Mapped through the `AuthSource` enum: `none`, `nomis`, `delius`, `auth`. Unknown or missing values become `NONE`. |
| `scope` (via `JwtGrantedAuthoritiesConverter`) and `authorities` | `authorities` | Spring's scope authorities (`SCOPE_*`) plus each string in the `authorities` claim, de-duplicated into a set |

`getPrincipal()` returns `userName ?: clientId`. Both converter classes and the token class are `open`, so services can extend them and plug them in through `oauth2 { tokenConverter = ... }`. The reactive converter must produce an `AuthAwareAuthenticationToken`.

## Authentication holders

`HmppsAuthenticationHolder` (servlet) and `HmppsReactiveAuthenticationHolder` (reactive, all members `suspend`) are beans that read the current security context.

| Member | Behaviour |
|---|---|
| `authentication` / `getAuthentication()` | Returns the `AuthAwareAuthenticationToken`. Throws `AuthenticationCredentialsNotFoundException` if there is none and `InsufficientAuthenticationException` if it is another type. The reactive version also throws `NoSuchElementException` if there is no security context. |
| `authenticationOrNull` | Returns null instead of throwing. This suits event listeners and batch jobs. |
| `principal` | `userName ?: clientId` |
| `username`, `clientId`, `roles`, `authSource` | Delegate to the token |
| `isClientOnly` | `userName == null` |
| `isOverrideRole(vararg roles)` | True if the authentication has any of the roles. The `ROLE_` prefix is optional on both sides. |
| `companion hasRoles(vararg roles)` | Static form that reads the context directly. It works with any `Authentication` type. |

Because the holders insist on `AuthAwareAuthenticationToken`, tests must use `@WithMockAuthUser` and not `@WithMockUser` (see [Test support](test-support.md)).

## Opting out

- Declare your own `SecurityFilterChain` / `SecurityWebFilterChain` bean, or
- `@SpringBootApplication(exclude = [HmppsResourceServerConfiguration::class])` (from `readme-contents/SpringResourceServer.md`).

`test-app/.../integration/auth/overrides/ResourceServerOverridesTest.kt` covers this path.
