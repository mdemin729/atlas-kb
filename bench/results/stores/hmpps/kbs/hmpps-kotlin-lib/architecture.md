---
title: Architecture
summary: Gradle module structure of hmpps-kotlin-lib, how its Spring Boot auto-configurations are registered and conditioned, and the design rule that every default backs off when the host app defines its own bean.
order: 10
sources:
  - settings.gradle.kts
  - build.gradle.kts
  - hmpps-kotlin-spring-boot-autoconfigure/build.gradle.kts
  - hmpps-kotlin-spring-boot-starter/build.gradle.kts
  - hmpps-kotlin-spring-boot-test-autoconfigure/build.gradle.kts
  - hmpps-kotlin-spring-boot-starter-test/build.gradle.kts
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
  - hmpps-kotlin-spring-boot-test-autoconfigure/src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
---

# Architecture

## Context view

hmpps-kotlin-lib is not a deployed service. It is a set of Maven artifacts that HMPPS (His Majesty's Prison and Probation Service) Kotlin/Spring Boot services put on their classpath. Everything it does happens inside the host application's Spring context. At run time the host application then talks to the systems that the library wires up for it:

```mermaid
flowchart LR
  subgraph host["Host HMPPS Spring Boot service"]
    lib["hmpps-kotlin-spring-boot-starter<br/>(auto-configuration)"]
    app["Service code"]
  end
  caller["API caller<br/>(UI, other service, SAR service)"]
  auth["HMPPS Auth<br/>(JWKS + /oauth/token)"]
  downstream["Downstream HMPPS APIs<br/>(e.g. prison-api)"]
  appinsights["Application Insights<br/>(via OpenTelemetry span attributes)"]
  caller -->|"Bearer JWT"| host
  lib -->|"fetch JWK set"| auth
  lib -->|"client_credentials token"| auth
  app -->|"authorised WebClient"| downstream
  lib -->|"GET /health/ping"| downstream
  lib -->|"clientId, username, userUuid"| appinsights
```

- **Callers** send requests that carry a JWT issued by HMPPS Auth. The library validates them as an OAuth2 resource server.
- **HMPPS Auth** is reached at two URLs that the host configures: `spring.security.oauth2.resourceserver.jwt.jwk-set-uri` for validating tokens, and the OAuth2 client provider `token-uri` for client-credentials tokens. The library hardcodes neither (see `test-app/src/main/resources/application.yml` for the usual shape).
- **Downstream APIs** are called through `WebClient`s built with the library's extension functions.
- **Application Insights** gets nothing from the library directly. The library sets attributes on the current OpenTelemetry `Span`, and the host's agent exports them.
- The **SAR service** calls the `/subject-access-request` endpoints that the library adds to the host.

## Container / module view

The Gradle build (`settings.gradle.kts`) has six subprojects. Four are published and two are test apps that are never published.

```mermaid
flowchart TD
  subgraph published["Published to Maven Central (group uk.gov.justice.service.hmpps)"]
    starter["hmpps-kotlin-spring-boot-starter"]
    autoconf["hmpps-kotlin-spring-boot-autoconfigure"]
    startertest["hmpps-kotlin-spring-boot-starter-test"]
    testautoconf["hmpps-kotlin-spring-boot-test-autoconfigure"]
  end
  subgraph internal["Not published"]
    testapp["test-app (servlet)"]
    testappreactive["test-app-reactive (WebFlux)"]
  end
  starter -->|"api"| autoconf
  startertest -->|"api"| testautoconf
  testautoconf -->|"implementation"| starter
  testapp --> starter
  testapp -->|"testImplementation"| startertest
  testappreactive --> starter
  testappreactive -->|"testImplementation"| startertest
```

| Module | Role | Build file |
|---|---|---|
| `hmpps-kotlin-spring-boot-autoconfigure` | Holds all of the runtime code: resource server security, web clients, authentication holders, client tracking, health/info helpers, SAR controllers. Packaged as a plain jar (`bootJar` disabled) with sources and javadoc jars. | `hmpps-kotlin-spring-boot-autoconfigure/build.gradle.kts` |
| `hmpps-kotlin-spring-boot-starter` | A starter with no code. It re-exports the autoconfigure module, the Spring Boot BOM `spring-boot-dependencies:4.1.1`, and the security, OAuth2 client and OAuth2 resource-server starters as `api` dependencies. | `hmpps-kotlin-spring-boot-starter/build.gradle.kts` |
| `hmpps-kotlin-spring-boot-test-autoconfigure` | Test helpers: `JwtAuthorisationHelper` and `@WithMockAuthUser`. | `hmpps-kotlin-spring-boot-test-autoconfigure/build.gradle.kts` |
| `hmpps-kotlin-spring-boot-starter-test` | A test starter with no code. It re-exports the test autoconfigure module, `spring-boot-starter-test` and `jjwt-impl`/`jjwt-jackson` 0.13.0. | `hmpps-kotlin-spring-boot-starter-test/build.gradle.kts` |
| `test-app` | A servlet (Spring MVC) sample and integration-test harness. It uses the `uk.gov.justice.hmpps.gradle-spring-boot` plugin, just as real HMPPS services do. | `test-app/build.gradle.kts` |
| `test-app-reactive` | The WebFlux version of the same harness. It excludes `spring-boot-starter-webmvc`/`tomcat`. | `test-app-reactive/build.gradle.kts` |

The root `build.gradle.kts` only sets `group = "uk.gov.justice.service.hmpps"` and `version = "3.1.0"` for all projects and configures the Nexus publish plugin.

## Component view (inside the autoconfigure module)

All runtime code is under `hmpps-kotlin-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/kotlin/`:

| Package | Main types | Page |
|---|---|---|
| `auth` | `HmppsResourceServerConfiguration`, `HmppsReactiveResourceServerConfiguration`, `AuthAwareTokenConverter`, `AuthAwareAuthenticationToken`, `AuthSource`, `HmppsAuthenticationHolder`, `HmppsReactiveAuthenticationHolder` | [Resource server and authentication](components/resource-server.md) |
| `auth.dsl` | `ResourceServerConfigurationCustomizer` and its sub-DSLs | [Resource server and authentication](components/resource-server.md) |
| `auth` (web client part), `auth.service` | `HmppsWebClientConfiguration`, `HmppsReactiveWebClientConfiguration`, `WebClient.Builder` extensions, `ProxySupport.kt`, `GlobalPrincipalOAuth2AuthorizedClientService` | [Web clients](components/web-clients.md) |
| `sar` | SAR controllers, service interfaces, `HmppsSubjectAccessRequestContent` | [Subject access request](components/subject-access-request.md) |
| `clienttracking`, `health` | `HmppsClientTrackingInterceptor`, `HmppsClientTrackingWebFilter`, `HealthPingCheck`, `ProductIdInfoContributor` | [Observability](components/observability.md) |
| `common` | `ErrorResponse` | [Subject access request](components/subject-access-request.md) |

Test helpers live in `hmpps-kotlin-spring-boot-test-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/test/kotlin/auth/` and are covered on [Test support](components/test-support.md).

## Key design decisions

### Auto-configuration registered through `AutoConfiguration.imports`

Spring Boot discovers the library's classes from `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`, so host applications never need to component-scan `uk.gov.justice.hmpps.kotlin`. The main file lists 13 classes. The test module's file lists only `JwtAuthorisationHelper`. Some of the listed classes are `@Component` or `@RestController` classes, not `@Configuration` classes (for example `HmppsAuthenticationHolder` and `HmppsSubjectAccessRequestController`). Listing them there registers them as beans in the same way.

### "Get out of the way": everything is conditional

The README sets the rule that the library provides opinionated defaults and backs off whenever the host defines its own. The code enforces it with Spring Boot conditions:

| Mechanism | Where it is used |
|---|---|
| `@ConditionalOnMissingBean` / `@ConditionalOnMissingFilterBean` | security filter chains, `ResourceServerConfigurationCustomizer`, `JwtDecoder`, authorized client managers/providers, client tracking beans |
| `@ConditionalOnMissingBean(name = [...])` | client tracking backs off if the host has a `clientTrackingInterceptor` or `clientTrackingWebFilter` bean |
| `@ConditionalOnBean` | web client config only if a `ClientRegistrationRepository` exists. SAR controllers only if the host implements a SAR service interface. |
| `@ConditionalOnProperty` / `@ConditionalOnBooleanProperty` | `hmpps.info.product-id-enabled` (default on), `hmpps.sar.template.enabled` (default off), `hmpps.test.jwt-helper-enabled` (default on) |

### Servlet and reactive twins

Most features exist twice, one version guarded by `@ConditionalOnWebApplication(type = SERVLET)` and one by `type = REACTIVE`. The autoconfigure module depends on both `spring-boot-starter-webmvc` and `spring-boot-starter-webflux` as `implementation` dependencies, so both variants compile. The host's web application type decides which one becomes active. Reactive variants use Kotlin `suspend` functions (via `kotlinx-coroutines-reactor`) and not `Mono` where the API is aimed at the host (`HmppsReactiveAuthenticationHolder`, the reactive SAR service interfaces).

### Ordering relative to Spring Boot's own auto-configuration

`HmppsResourceServerConfiguration` is `@AutoConfigureBefore(WebMvcAutoConfiguration::class)` (reactive: `WebFluxAutoConfiguration`). `HmppsWebClientConfiguration` is `@AutoConfigureAfter(OAuth2ClientWebSecurityAutoConfiguration::class)` so the `ClientRegistrationRepository` already exists when its `@ConditionalOnBean` is evaluated.

### Platform baseline

The baseline is Java 21 toolchain, Kotlin 2.4.10 and Spring Boot 4.1.1, with ktlint 1.5.0 enforced as part of `check`. Major library versions follow major Spring Boot upgrades (see `release-notes/3.x.md`: 3.0.0 = Spring Boot 4.1.0).

## Directory layout

| Path | Contents |
|---|---|
| `hmpps-kotlin-spring-boot-autoconfigure/` | runtime library code and its unit tests |
| `hmpps-kotlin-spring-boot-test-autoconfigure/` | test helper code and its tests. `test-suppressions.xml` is used for dependency checks. |
| `hmpps-kotlin-spring-boot-starter/`, `hmpps-kotlin-spring-boot-starter-test/` | build files only |
| `test-app/`, `test-app-reactive/` | sample apps that come from the HMPPS template (they include `helm_deploy/`, `docker-compose.yml`, `.circleci/` left over from the template) and integration tests |
| `readme-contents/` | user-facing docs for each component |
| `release-notes/` | changelog by major version (`1.x.md`, `2.x.md`, `3.x.md`) |
| `.github/workflows/` | CI and publishing (see [Development](development.md)) |
