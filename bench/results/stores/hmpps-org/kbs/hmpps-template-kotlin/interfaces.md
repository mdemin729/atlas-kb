---
title: Interfaces
summary: Endpoints the template service exposes and the external services, packages and configuration it consumes (HMPPS Auth, starter library, Application Insights).
order: 20
provides:
  - kind: http-endpoint
    name: "GET /example/time"
    note: Returns server LocalDateTime; needs ROLE_TEMPLATE_KOTLIN__UI
  - kind: http-endpoint
    name: "GET /health"
    note: Spring Actuator health with details and probes
  - kind: http-endpoint
    name: "GET /info"
    note: Spring Actuator info
  - kind: service
    name: "hmpps-template-kotlin"
    note: Deployed service and container image
consumes:
  - kind: service
    name: "hmpps-auth"
    note: JWKS, OAuth token endpoint and health ping, via HMPPS_AUTH_URL
  - kind: http-endpoint
    name: "GET /auth/health/ping"
    note: HMPPS Auth health ping used by the hmppsAuth health indicator
  - kind: http-endpoint
    name: "GET /auth/.well-known/jwks.json"
    note: JWT signing keys for the resource server
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-webflux"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-webclient"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /example/time` | Returns the current `LocalDateTime` as JSON. Requires role `ROLE_TEMPLATE_KOTLIN__UI`. Template-only; meant to be removed on bootstrap. | `src/main/kotlin/uk/gov/justice/digital/hmpps/templatepackagename/ExampleResource.kt` |
| http-endpoint | `GET /health` | Actuator health, with `show-details` and `show-components` always on and probes enabled. Includes the `hmppsAuth` component. | `src/main/resources/application.yml:43-56` |
| http-endpoint | `GET /info` | Actuator info (`info.app.name`, `version`). | `src/main/resources/application.yml:1-3,48` |
| http-endpoint | `/v3/api-docs`, `/swagger-ui/index.html` | Springdoc paths (defaults, not set in the repo). Enabled only in dev and test. | `src/main/resources/application.yml:61-67`, `helm_deploy/values-dev.yaml:14-15` |
| service | `hmpps-template-kotlin` | Container image `ghcr.io/ministryofjustice/hmpps-template-kotlin` and ECR image. Hosts are `template-kotlin-dev.hmpps.service.justice.gov.uk`, `template-kotlin-preprod.hmpps.service.justice.gov.uk` and `template-kotlin.hmpps.service.justice.gov.uk`. | `docker-compose.yml`, `src/main/kotlin/.../config/OpenApiConfiguration.kt`, `helm_deploy/values-dev.yaml` |

No topics, datastores, CLI commands or scheduled jobs are provided.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` | OAuth2/JWT issuer. Base URL comes from `hmpps-auth.url` (env `HMPPS_AUTH_URL`). Dev: `https://sign-in-dev.hmpps.service.justice.gov.uk/auth`. Prod: `https://sign-in.hmpps.service.justice.gov.uk/auth`. Local: `http://localhost:8090/auth`. | `application.yml:14-23`, `helm_deploy/values-dev.yaml`, `helm_deploy/values-prod.yaml`, `application-dev.yml` |
| http-endpoint | `GET /auth/health/ping` | Health ping for the `hmppsAuth` indicator. | `src/main/kotlin/.../health/HealthPingCheck.kt`, `integration/wiremock/HmppsAuthMockServer.kt` |
| http-endpoint | `GET /auth/.well-known/jwks.json` | Fetched to validate inbound JWTs. | `application.yml:18` |
| http-endpoint | `POST /auth/oauth/token` | Token URI configured for the `hmpps-auth` OAuth client provider. The app defines no outbound client call that uses it. | `application.yml:23` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | Version 3.1.0. | `build.gradle.kts:7` |
| package | `org.springframework.boot:spring-boot-starter-webflux` | | `build.gradle.kts:8` |
| package | `org.springframework.boot:spring-boot-starter-webclient` | | `build.gradle.kts:9` |
| package | `org.springdoc:springdoc-openapi-starter-webmvc-ui` | Version 3.2.0, with swagger-ui webjar pinned to 5.34.1. | `build.gradle.kts:10-14` |
| service | Azure Application Insights | Java agent `applicationinsights-agent*.jar`. Secret `APPLICATIONINSIGHTS_CONNECTION_STRING` comes from Kubernetes secret `hmpps-template-kotlin-application-insights`. | `Dockerfile`, `helm_deploy/hmpps-template-kotlin/values.yaml:37-39` |

### Required configuration (names only)

| Name | Purpose |
|---|---|
| `HMPPS_AUTH_URL` | HMPPS Auth base URL (required at startup) |
| `SERVER_PORT` | HTTP port, 8080 |
| `APPLICATIONINSIGHTS_CONFIGURATION_FILE` | `applicationinsights.json`, or `applicationinsights.dev.json` in dev |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | Secret from Kubernetes |
| `SPRINGDOC_API-DOCS_ENABLED`, `SPRINGDOC_SWAGGER-UI_ENABLED` | Enable API docs (dev only) |
| `api.timeout`, `api.health-timeout` | Optional WebClient timeouts (defaults 20s and 2s) |
