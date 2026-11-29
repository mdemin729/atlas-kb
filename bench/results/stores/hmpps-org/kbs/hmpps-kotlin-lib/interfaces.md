---
title: Interfaces
summary: What crosses the boundary of hmpps-kotlin-lib - the four Maven artifacts and their public Kotlin APIs, the SAR HTTP endpoints added to host services, configuration properties, and the libraries and services it relies on.
order: 20
sources:
  - build.gradle.kts
  - hmpps-kotlin-spring-boot-autoconfigure/build.gradle.kts
  - hmpps-kotlin-spring-boot-starter/build.gradle.kts
  - hmpps-kotlin-spring-boot-test-autoconfigure/build.gradle.kts
  - hmpps-kotlin-spring-boot-starter-test/build.gradle.kts
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/sar/HmppsSubjectAccessRequestController.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/sar/HmppsSubjectAccessRequestTemplateController.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/health/HealthCheckHelpers.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/HmppsResourceServerConfiguration.kt
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/auth/ProxySupport.kt
  - test-app/src/main/resources/application.yml
provides:
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
    note: Runtime starter; the dependency host services declare
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-autoconfigure"
    note: All runtime code; pulled in transitively by the starter
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter-test"
    note: Test starter (testImplementation)
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-test-autoconfigure"
    note: Test helper code; pulled in by starter-test
  - kind: http-endpoint
    name: "GET /subject-access-request"
    note: Added to host services that implement a SAR service interface; role SAR_DATA_ACCESS
  - kind: http-endpoint
    name: "GET /subject-access-request/template"
    note: Opt-in via hmpps.sar.template.enabled; returns the service's mustache template
consumes:
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-webmvc"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-webflux"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-security"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-security-oauth2-client"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-security-oauth2-resource-server"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-actuator"
  - kind: package
    name: "org.springframework.boot:spring-boot-dependencies"
    note: BOM re-exported by the starters
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-common"
  - kind: package
    name: "org.jetbrains.kotlinx:kotlinx-coroutines-reactor"
  - kind: package
    name: "org.jetbrains.kotlinx:kotlinx-coroutines-jdk8"
  - kind: package
    name: "io.opentelemetry.instrumentation:opentelemetry-instrumentation-annotations"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-test"
    note: Test artifacts only
  - kind: package
    name: "org.springframework.security:spring-security-test"
    note: Test artifacts only
  - kind: package
    name: "io.jsonwebtoken:jjwt-impl"
    note: Test artifacts only
  - kind: package
    name: "io.jsonwebtoken:jjwt-jackson"
    note: Test artifacts only
  - kind: service
    name: "hmpps-auth"
    note: JWKS for token validation and token endpoint for client credentials; URLs supplied by host config
  - kind: http-endpoint
    name: "GET /health/ping"
    note: Called on downstream services by HealthPingCheck / ReactiveHealthPingCheck subclasses
---

# Interfaces

hmpps-kotlin-lib is a library, so most of what it "provides" is Maven artifacts and Kotlin APIs. It does also add HTTP endpoints to every host service that turns the feature on.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | Runtime starter, version `3.1.0`. Re-exports the autoconfigure module, the Spring Boot 4.1.1 BOM and the security/OAuth2 starters. | `hmpps-kotlin-spring-boot-starter/build.gradle.kts`, `build.gradle.kts` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-autoconfigure` | All runtime code, with sources and javadoc jars | `hmpps-kotlin-spring-boot-autoconfigure/build.gradle.kts` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter-test` | Test starter | `hmpps-kotlin-spring-boot-starter-test/build.gradle.kts` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-test-autoconfigure` | `JwtAuthorisationHelper`, `@WithMockAuthUser` | `hmpps-kotlin-spring-boot-test-autoconfigure/build.gradle.kts` |
| http-endpoint | `GET /subject-access-request` | Query `prn`, `crn`, `fromDate`, `toDate`. Responses 200/204/209/400/401/403/500. Role `SAR_DATA_ACCESS` (+ `hmpps.sar.additionalAccessRole`). Present only when the host implements a SAR service interface. | `.../sar/HmppsSubjectAccessRequestController.kt:31`, `.../sar/HmppsSubjectAccessRequestReactiveController.kt` |
| http-endpoint | `GET /subject-access-request/template` | `text/plain` Mustache template. Enabled by `hmpps.sar.template.enabled=true`. | `.../sar/HmppsSubjectAccessRequestTemplateController.kt:44` |
| other | Kotlin API package `uk.gov.justice.hmpps.kotlin.auth` | `AuthAwareAuthenticationToken`, `AuthAwareTokenConverter`, `AuthSource`, `HmppsAuthenticationHolder`, `HmppsReactiveAuthenticationHolder`, `authorisedWebClient`, `healthWebClient`, `unauthenticatedWebClient`, `reactiveAuthorisedWebClient`, `reactiveHealthWebClient`, `usernameAwareTokenRequestOAuth2AuthorizedClientManager`, `reactiveUsernameAwareTokenRequestOAuth2AuthorizedClientManager`, `oAuth2AuthorizedClientProvider`, `ServletRequestResponseNonNullFilterFunction` | `.../auth/*.kt` |
| other | Kotlin API package `uk.gov.justice.hmpps.kotlin.auth.dsl` | `ResourceServerConfigurationCustomizer` DSL | `.../auth/dsl/*.kt` |
| other | Kotlin API package `uk.gov.justice.hmpps.kotlin.sar` | `HmppsPrison/Probation/PrisonProbationSubjectAccessRequest(Reactive)Service`, `HmppsSubjectAccessRequestContent`, `Attachment`, `AttachmentHeader` | `.../sar/*.kt` |
| other | Kotlin API packages `uk.gov.justice.hmpps.kotlin.health`, `.clienttracking`, `.common` | `HealthPingCheck`, `ReactiveHealthPingCheck`, `ProductIdInfoContributor`, `HmppsClientTrackingInterceptor`, `HmppsClientTrackingWebFilter`, `ErrorResponse` | `.../health/*.kt`, `.../clienttracking/*.kt`, `.../common/ErrorResponse.kt` |
| other | Kotlin API package `uk.gov.justice.hmpps.test.kotlin.auth` | `JwtAuthorisationHelper`, `WithMockAuthUser` | `hmpps-kotlin-spring-boot-test-autoconfigure/src/main/kotlin/...` |
| other | Actuator `/info` detail `productId` | From property `product-id` | `.../health/ProductIdInfoContributor.kt` |
| other | Span attributes `clientId`, `username`, `enduser.id`, `userUuid` | Set on the OpenTelemetry span of each request | `.../clienttracking/HmppsClientTrackingConfiguration.kt:59` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `org.springframework.boot:spring-boot-starter-webmvc`, `-webflux`, `-security`, `-security-oauth2-client`, `-security-oauth2-resource-server`, `-actuator` | Spring Boot 4.1.1 | `hmpps-kotlin-spring-boot-autoconfigure/build.gradle.kts` |
| package | `org.springframework.boot:spring-boot-dependencies` | BOM 4.1.1, `api(platform(...))` | `hmpps-kotlin-spring-boot-starter/build.gradle.kts` |
| package | `org.springdoc:springdoc-openapi-starter-common` | 3.0.3, OpenAPI annotations on the SAR controllers | `hmpps-kotlin-spring-boot-autoconfigure/build.gradle.kts` |
| package | `org.jetbrains.kotlinx:kotlinx-coroutines-reactor`, `kotlinx-coroutines-jdk8` | `suspend` reactive APIs | same |
| package | `io.opentelemetry.instrumentation:opentelemetry-instrumentation-annotations` | 2.28.1, `Span.current()` | same |
| package | `org.springframework.boot:spring-boot-starter-test`, `org.springframework.security:spring-security-test`, `io.jsonwebtoken:jjwt-impl`, `io.jsonwebtoken:jjwt-jackson` | Test artifacts only. jjwt 0.13.0. | `hmpps-kotlin-spring-boot-test-autoconfigure/build.gradle.kts`, `hmpps-kotlin-spring-boot-starter-test/build.gradle.kts` |
| service | `hmpps-auth` | JWK set (resource server) and token endpoint (client credentials). The library hardcodes no URL; the test app uses `${api.base.url.hmpps-auth}/.well-known/jwks.json` and `/oauth/token` with provider id `hmpps-auth`. | `.../auth/HmppsResourceServerConfiguration.kt:71`, `test-app/src/main/resources/application.yml` |
| http-endpoint | `GET /health/ping` | Called on each downstream service a host checks | `.../health/HealthCheckHelpers.kt:19` |
| other | Config `spring.security.oauth2.resourceserver.jwt.jwk-set-uri` | **Required** for the servlet `locallyCachedJwtDecoder` | `.../auth/HmppsResourceServerConfiguration.kt:71` |
| other | Config `spring.security.oauth2.client.registration.*` | Its presence (a `ClientRegistrationRepository`) enables the web client beans | `.../auth/HmppsWebClientConfiguration.kt:60` |
| other | Config `hmpps.sar.additionalAccessRole`, `hmpps.sar.template.enabled`, `hmpps.sar.template.path` | SAR endpoints | `.../sar/*Controller.kt` |
| other | Config `hmpps.info.product-id-enabled`, `product-id` | Info contributor | `.../health/ProductIdInfoContributor.kt` |
| other | Config `hmpps.test.jwt-helper-enabled` | Test helper switch | `.../test/kotlin/auth/JwtAuthorisationHelper.kt:30` |
| other | Env `HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY`; system props `https.proxyHost`, `http.proxyHost`, `*.proxyPort`, `*.nonProxyHosts` | Outbound proxy | `.../auth/ProxySupport.kt` |
| other | Publishing secrets `OSSRH_USERNAME`, `OSSRH_PASSWORD`, `ORG_GRADLE_PROJECT_signingKey`, `ORG_GRADLE_PROJECT_signingPassword` | Build time only | `build.gradle.kts`, `.github/workflows/publish.yml` |
