---
title: Development, build and deployment
summary: How to build, run locally, test, configure and deploy (Gradle, JDK 25, Docker, Helm, GitHub Actions pipeline dev -> preprod -> prod).
order: 40
sources:
  - README.md
  - build.gradle.kts
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-activities-management-orchestrator-api/values.yaml
  - helm_deploy/values-dev.yaml
---

# Development, build and deployment

## Tooling

JDK 25 (`kotlin { jvmToolchain(25) }`), Kotlin 2.4.x, Gradle wrapper, plugin `uk.gov.justice.hmpps.gradle-spring-boot`. Lint with ktlint.

| Task | Command |
|---|---|
| Build | `./gradlew clean build` |
| Tests | `./gradlew test` |
| Lint / format | `./gradlew ktlintCheck` / `./gradlew ktlintFormat` |
| Run (dev profile) | `SPRING_PROFILES_ACTIVE=dev ./gradlew bootRun` |
| Run with `.env` | `./run-local.sh` |

## Local configuration

Create a `.env` with `SYSTEM_CLIENT_ID`, `SYSTEM_CLIENT_SECRET`, `HMPPS_AUTH_URL`, `ACTIVITIES_API_URL`, `PRISONER_SEARCH_API_URL`, `PRISON_API_URL` (dev URLs are in `README.md`). Client id/secret come from the dev Kubernetes secrets. Escape `$` as `\$`. `HTTP/` holds IntelliJ HTTP client requests for manual calls.

## Tests

`src/test` has controller tests, service tests, client tests, and integration tests (`integration/`) that use WireMock servers for HMPPS Auth, Activities API, Prison API and Prisoner Search API (`integration/wiremock/`). `ResourceSecurityTest` and `OpenApiDocsTest` check role annotations and docs.

## Deployment

```mermaid
flowchart LR
  push["push"] --> verify["gradle_verify<br/>assemble check"]
  push --> lint["helm_lint dev/preprod/prod"]
  verify --> build["docker build + push ghcr.io (main only)"]
  build --> dev["deploy_dev"]
  lint --> dev
  dev --> preprod["deploy_preprod"]
  preprod --> prod["deploy_prod"]
```

`.github/workflows/pipeline.yml` reuses `ministryofjustice/hmpps-github-actions` workflows. The image is `ghcr.io/ministryofjustice/hmpps-activities-management-orchestrator-api`, signed with SBOM. Additional workflows run CodeQL, OWASP, Snyk and Veracode scans.

Helm chart in `helm_deploy/`: `values.yaml` sets 4 replicas, port 8080, ingress with ModSecurity in `DetectionOnly` (paranoia level 2), `productId: DPS028`. Dev overrides replicas to 2 and host `activities-orchestrator-api-dev.prison.service.justice.gov.uk`, and enables springdoc (Swagger UI) via env. Other env values are in `values-preprod.yaml` and `values-prod.yaml`.

Secrets (names only) from namespace secrets: `SYSTEM_CLIENT_ID`, `SYSTEM_CLIENT_SECRET`, `APPLICATIONINSIGHTS_CONNECTION_STRING`, and the proxy variables `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY`, `JAVA_PROXY_TOOL_OPTIONS`. JVM flags include `-XX:-UseBASE64Intrinsics` (a JDK bug workaround, per commit history).

Application Insights is configured via `applicationinsights.json` / `applicationinsights.dev.json`.
