---
title: hmpps-kotlin-lib
summary: Spring Boot starter for HMPPS Kotlin services providing JWT resource-server security, HMPPS Auth web clients, SAR endpoints, App Insights client tracking, health helpers and test JWT utilities.
order: 0
sources:
  - README.md
  - settings.gradle.kts
  - build.gradle.kts
  - hmpps-kotlin-spring-boot-autoconfigure/src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
---

# hmpps-kotlin-lib

hmpps-kotlin-lib is a Spring Boot starter library from the Ministry of Justice. It shares the common patterns that grew up in HMPPS services built from the `hmpps-template-kotlin` template. A host service adds `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` (current version `3.1.0`), and Spring Boot auto-configuration gives it opinionated defaults:

- a stateless OAuth2 resource server that validates HMPPS Auth JWTs into an `AuthAwareAuthenticationToken`
- OAuth2 client-credentials `WebClient` builders with a shared token cache, timeouts and proxy support
- standard subject access request endpoints
- App Insights client tracking
- health-ping and `/info` helpers

A companion `hmpps-kotlin-spring-boot-starter-test` provides an in-memory JWT issuer/decoder and `@WithMockAuthUser` for tests.

The guiding rule is "provide sensible defaults, then get out of the way". Every bean is conditional: on servlet vs reactive stack, on missing beans, or on properties. A service that already defines its own filter chain, client manager or tracking interceptor keeps it, and the customisation DSLs cover the common variations without needing a full override. Nearly every feature has servlet and reactive (WebFlux plus coroutines) twins.

The repository is a Gradle multi-module build. Four modules are published to Maven Central (two code modules and two dependency-only starters). Two sample apps, `test-app` and `test-app-reactive`, act as integration-test harnesses and worked examples.

**Technologies:** Kotlin 2.4.10, Java 21, Spring Boot 4.1.1 (Spring Security 7, WebMVC and WebFlux), Reactor Netty, kotlinx-coroutines, OpenTelemetry API, springdoc OpenAPI, jjwt (tests), Gradle 9.6.1, GitHub Actions, Sonatype Central.

```mermaid
flowchart LR
  dev["HMPPS service team"] -->|"depends on starter"| host
  subgraph host["Host HMPPS Kotlin service"]
    lib["hmpps-kotlin-lib auto-configuration"]
  end
  caller["Callers incl. SAR service"] -->|"Bearer JWT / GET /subject-access-request"| host
  host -->|"JWKS + client_credentials"| auth["HMPPS Auth"]
  host -->|"authorised WebClient, GET /health/ping"| apis["Downstream HMPPS APIs"]
  host -->|"span attributes"| ai["Application Insights"]
  repo["This repository"] -->|"publish via GitHub Actions"| central["Maven Central"]
  central --> dev
```

## Pages

- [Architecture](architecture.md): Gradle module structure of hmpps-kotlin-lib, how its Spring Boot auto-configurations are registered and conditioned, and the design rule that every default backs off when the host app defines its own bean.
- [Interfaces](interfaces.md): What crosses the boundary of hmpps-kotlin-lib - the four Maven artifacts and their public Kotlin APIs, the SAR HTTP endpoints added to host services, configuration properties, and the libraries and services it relies on.
- [Resource server and authentication](components/resource-server.md): The default JWT resource-server SecurityFilterChain, the ResourceServerConfigurationCustomizer DSL, AuthAwareTokenConverter claim mapping and the HmppsAuthenticationHolder helpers (servlet and reactive).
- [Web clients and OAuth2 client credentials](components/web-clients.md): WebClient.Builder extension functions (authorised, health, unauthenticated, reactive), the global-principal token cache, username-aware token requests, timeouts and HTTP proxy resolution.
- [Subject access request (SAR) endpoints](components/subject-access-request.md): How implementing a HmppsSubjectAccessRequestService interface adds GET /subject-access-request and the optional /subject-access-request/template endpoint, with their roles, parameters, status codes and response schema.
- [Client tracking, health checks and info](components/observability.md): App Insights client tracking (clientId/username/userUuid span attributes from the bearer JWT), the HealthPingCheck base classes that call /health/ping, and the productId info contributor.
- [Test support (starter-test)](components/test-support.md): JwtAuthorisationHelper (in-memory RSA key, primary JwtDecoder, token and header builders) and @WithMockAuthUser for tests in host services; covers the decoder conflict and the hmpps.test.jwt-helper-enabled switch.
- [Runtime flows](flows.md): Sequence diagrams for an authenticated inbound request, an outbound authorised WebClient call with cached client-credentials tokens, the username-aware token variant, and a SAR request.
- [Development, testing and publishing](development.md): How to build and test the library with Gradle, how the test apps are used as integration harnesses, the GitHub Actions pipeline, and how versions are released to Maven Central via Sonatype.
- [Glossary](glossary.md): HMPPS domain terms and library-specific names (HMPPS Auth, SAR, PRN/CRN, NOMIS, nDelius, AuthSource, global-system-principal, DPS product id) used across this codebase.
