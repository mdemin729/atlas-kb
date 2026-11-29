---
title: Development and deployment
summary: How to build, run, test, lint and deploy the service, plus configuration, CI pipeline and environments.
order: 50
sources:
  - README.md
  - build.gradle.kts
  - .github/workflows/pipeline.yml
  - helm_deploy
  - docker-compose.yml
  - src/main/resources/application.yml
---

# Development and deployment

## Tooling

Gradle (Kotlin DSL) with the `uk.gov.justice.hmpps.gradle-spring-boot` plugin, JVM toolchain 25, ktlint, OWASP dependency-check. Key libraries: `hmpps-kotlin-spring-boot-starter`, Spring Data JPA, Flyway, PostgreSQL driver, springdoc-openapi. Tests: `hmpps-kotlin-spring-boot-starter-test`, H2, WireMock (HMPPS Auth stub, `HmppsAuthMockServer.kt`), swagger-parser (`OpenApiDocsTest`).

## Commands

| Task | Command |
|---|---|
| Run app + HMPPS Auth | `docker compose pull && docker compose up` |
| Only Auth (run app from IDE with `dev` profile) | `docker compose up --scale hmpps-manage-custody-mailbox-register-api=0` |
| Verify | `./gradlew check` |
| Lint / format | `./gradlew ktlintCheck` / `./gradlew ktlintFormat` |
| Build jar for Docker | `./gradlew clean assemble` then copy `build/libs/*.jar` to repo root |

The `dev` profile reads optional `.env.dev` (see `.env.dev.example`); DB settings come from `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASS`.

## Configuration

| Name | Purpose |
|---|---|
| `HMPPS_AUTH_URL` | HMPPS Auth base URL (`hmpps-auth.url`; dev default `http://localhost:8090/auth`) |
| `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASS` | PostgreSQL connection (from secret `rds-instance-output`) |
| `APPLICATIONINSIGHTS_CONNECTION_STRING`, `APPLICATIONINSIGHTS_CONFIGURATION_FILE` | Telemetry |
| `SPRINGDOC_API-DOCS_ENABLED`, `SPRINGDOC_SWAGGER-UI_ENABLED` | Enable Swagger in an environment |
| `client.creds.client.id` / `.secret` | OAuth client registration properties referenced in `application.yml` |

## CI/CD

`.github/workflows/pipeline.yml`: helm lint (dev, preprod, prod) → create app version → `./gradlew assemble check` (Java 25) → on `main`, build and push Docker image to `ghcr.io/ministryofjustice/hmpps-manage-custody-mailbox-register-api` (SBOM, signed) → deploy dev → preprod → prod (Slack notification on prod). Reusable workflows come from `ministryofjustice/hmpps-github-actions@v2`. Separate workflows run CodeQL, OWASP, Snyk and Veracode scans.

## Deployment

Helm chart in `helm_deploy/hmpps-manage-custody-mailbox-register-api` using `generic-service`; 2 replicas, port 8080, ModSecurity-enabled ingress, IP allowlist groups `digital_staff_and_mojo` and `moj_cloud_platform`. Dev host: `manage-custody-mailbox-register-api-dev.hmpps.service.justice.gov.uk`. Health: `/health`, `/info` (base path `/`).
