---
title: Client tracking, health checks and info
summary: App Insights client tracking (clientId/username/userUuid span attributes from the bearer JWT), the HealthPingCheck base classes that call /health/ping, and the productId info contributor.
order: 60
sources:
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/clienttracking/HmppsClientTrackingConfiguration.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/clienttracking/HmppsClientTrackingInterceptor.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/clienttracking/HmppsClientTrackingWebFilter.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/health/HealthCheckHelpers.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/health/ProductIdInfoContributor.kt
  - readme-contents/AppInsightsClientTracking.md
  - readme-contents/HealthChecks.md
  - readme-contents/InfoContributors.md
---

# Client tracking, health checks and info

## App Insights client tracking

### What it does

For every matching incoming request that has an `Authorization` header starting with `Bearer `, `defaultTrackingDetails` (`clienttracking/HmppsClientTrackingConfiguration.kt:59`) parses the JWT **without verifying it** (`com.nimbusds.jwt.SignedJWT.parse`) and sets attributes on the current OpenTelemetry span (`Span.current()`):

| JWT claim | Span attribute | App Insights location |
|---|---|---|
| `user_name` | `username` | customDimensions |
| `user_name` | `enduser.id` | top-level `user_Id` |
| `user_uuid` | `userUuid` | customDimensions (added in 3.1.0) |
| `client_id` | `clientId` | customDimensions |

A `ParseException` is logged as a warning and the request continues. The tracking never blocks a request: the interceptor always returns `true`. The library depends only on `opentelemetry-instrumentation-annotations`, so the export to App Insights relies on the host's agent setup, which this repository does not show.

The `?: { log?.warn(...) }` branch for a missing `client_id` creates a lambda but never calls it, so no warning is actually logged.

### Wiring

| Stack | Bean / config | Condition |
|---|---|---|
| Servlet | `HmppsClientTrackingConfiguration` (a `WebMvcConfigurer`) registers the `HmppsClientTrackingInterceptor` bean from `HmppsClientTrackingInterceptorConfiguration` with its `includePaths`/`excludePaths` | no bean named `clientTrackingInterceptor`. The interceptor bean is `@ConditionalOnMissingBean`. |
| Reactive | `HmppsReactiveClientTrackingConfiguration.hmppsClientTrackingWebFilter` | no bean named `clientTrackingWebFilter`, and `@ConditionalOnMissingFilterBean` |

The name-based conditions exist because services generated from the HMPPS Kotlin template often already have their own `ClientTrackingInterceptor`/`ClientTrackingWebFilter`. The library then does nothing, and you must not use those names for your own customised beans.

### Customisation

Declare your own `HmppsClientTrackingInterceptor` / `HmppsClientTrackingWebFilter` bean with any of:

- `includePaths` (default `listOf("/**")`)
- `excludePaths` (default empty)
- `setTrackingDetails: Any.(String) -> Unit` (receives the raw header value)

The reactive filter uses `PathPatternMatcher`, where an exclusion beats an inclusion. Opt out with `@SpringBootApplication(exclude = [HmppsClientTrackingConfiguration::class])`.

## Health ping checks

`health/HealthCheckHelpers.kt` provides two abstract base classes. A host subclasses them once per downstream dependency and passes a `WebClient`, usually one from `healthWebClient(url)`:

| Class | Implements | Behaviour |
|---|---|---|
| `HealthPingCheck(webClient)` | `HealthIndicator` | Blocking `GET /health/ping` |
| `ReactiveHealthPingCheck(webClient)` | `ReactiveHealthIndicator` | Non-blocking `GET /health/ping` |

| Result | Health |
|---|---|
| 2xx | `UP` with detail `HttpStatus` |
| `WebClientResponseException` | `DOWN` with details `body` and `HttpStatus` |
| any other exception (timeouts and so on) | `DOWN` with the exception |
| no response (servlet) | `DOWN`, `HttpStatus` = "No response returned from ping" |

The health component name follows the bean name. For example, `test-app/src/main/kotlin/uk/gov/justice/digital/hmpps/testapp/health/HealthPingCheck.kt` declares `@Component("hmppsAuth")` and `@Component("prisonApi")` subclasses.

## Product ID info contributor

`ProductIdInfoContributor` (`health/ProductIdInfoContributor.kt`) adds `"productId": <product-id>` to the actuator `/info` response. The value comes from the `product-id` property and is `default` if that is missing. Disable it with `hmpps.info.product-id-enabled=false`. The test app sets `product-id: DPS000`.
