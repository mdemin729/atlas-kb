---
title: Architecture
summary: Structure of the hmpps-template-kotlin Spring Boot template service, its context, modules, design decisions and directory layout.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/templatepackagename/ExampleResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/templatepackagename/config/WebClientConfiguration.kt
  - helm_deploy/hmpps-template-kotlin/values.yaml
---

# Architecture

`hmpps-template-kotlin` is a GitHub template repository for new HMPPS Kotlin microservices. It is a runnable Spring Boot application with almost no business logic. Most behaviour comes from the shared `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` library (`build.gradle.kts:7`). Teams copy the repo, then rename it (the README describes a `rename-project.bash` script; that script is not in this checkout).

## Context

```mermaid
flowchart LR
  client["API client or UI service<br/>(bearer JWT)"]
  app["hmpps-template-kotlin<br/>(Spring Boot, port 8080)"]
  auth["HMPPS Auth<br/>(HMPPS_AUTH_URL)"]
  ai["Azure Application Insights"]
  k8s["Kubernetes probes / Cloud Platform"]
  client -->|"HTTP + JWT"| app
  app -->|"fetch JWKS, health ping"| auth
  app -->|"telemetry via Java agent"| ai
  k8s -->|"GET /health, /info"| app
```

- Callers present JWTs issued by HMPPS Auth. The app validates them against the JWKS at `${hmpps-auth.url}/.well-known/jwks.json` (`src/main/resources/application.yml:18`).
- The app has no database, queue or downstream API client. The only outbound call is the HMPPS Auth health ping.

## Components

```mermaid
flowchart TD
  subgraph app["Spring Boot application"]
    main["HmppsTemplateKotlin (main)"]
    ex["ExampleResource<br/>GET /example/time"]
    eh["HmppsTemplateKotlinExceptionHandler"]
    oa["OpenApiConfiguration"]
    wc["WebClientConfiguration"]
    hp["HmppsAuthHealthPing (bean hmppsAuth)"]
  end
  starter["hmpps-kotlin-spring-boot-starter"]
  main --> starter
  wc --> hp
  hp -->|"GET /auth/health/ping"| auth["HMPPS Auth"]
  starter -->|"JWT resource server, ErrorResponse, HealthPingCheck"| app
```

| Part | File | Role |
|---|---|---|
| Example endpoint | `ExampleResource.kt` | `GET /example/time`, guarded by `ROLE_TEMPLATE_KOTLIN__UI`. A TODO says it exists for the HMPPS TypeScript template and should be removed on bootstrap. |
| Exception handler | `config/HmppsTemplateKotlinExceptionHandler.kt` | Maps validation, no-resource, access-denied, method-not-allowed and generic exceptions to the starter's `ErrorResponse` (400/404/403/405/500). |
| OpenAPI | `config/OpenApiConfiguration.kt` | Builds the OpenAPI bean with dev, preprod, prod and local server URLs. Security schemes are a TODO. |
| WebClient | `config/WebClientConfiguration.kt` | Defines `hmppsAuthHealthWebClient` using the starter's `healthWebClient`. Timeouts are `api.health-timeout` (default 2s) and `api.timeout` (default 20s). |
| Health | `health/HealthPingCheck.kt` | Registers the `hmppsAuth` health indicator by pinging HMPPS Auth. |

See [Interfaces](interfaces.md) for the contract and [Development](development.md) for build and deploy.

## Key design decisions

- **Template, not product.** Names, package `templatepackagename` and hostnames are placeholders to be renamed.
- **Shared starter for cross-cutting concerns.** Auth, error shape, health checks and test helpers live in `hmpps-kotlin-spring-boot-starter` and `-test`, so every HMPPS service behaves alike.
- **Stateless service.** There is no persistence layer, so there is no data model page.
- **Swagger disabled by default.** `springdoc.api-docs.enabled` and `swagger-ui.enabled` are false in `application.yml`. `helm_deploy/values-dev.yaml` enables them for dev only. The test profile enables them.
- **Health and info at root.** `management.endpoints.web.base-path: /` exposes only `info` and `health`, with probes enabled.
- **Mixed web stacks.** The build includes both `spring-boot-starter-webflux` (for `WebClient`) and `springdoc-openapi-starter-webmvc-ui`. The handler uses servlet types such as `NoResourceFoundException` from `org.springframework.web.servlet`, so the server runs as servlet MVC. This is inferred from imports and not verified at runtime.
- **Java 25 / Kotlin** toolchain (`build.gradle.kts:24-31`).

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/.../templatepackagename/` | Application code (main class `HmppsTemplateKotlin.kt`, `ExampleResource.kt`, `config/`, `health/`) |
| `src/main/resources/` | `application.yml`, `application-dev.yml`, `logback-spring.xml`, `banner.txt` |
| `src/test/` | Integration tests extending `IntegrationTestBase`, with a WireMock HMPPS Auth stub |
| `helm_deploy/` | Helm chart (`generic-service` and `generic-prometheus-alerts` dependencies) and per-environment values |
| `.github/workflows/` | CI/CD pipeline and security scans |
| `Dockerfile`, `docker-compose.yml` | Image build and local run with HMPPS Auth |
| `applicationinsights*.json` | Application Insights agent config |
