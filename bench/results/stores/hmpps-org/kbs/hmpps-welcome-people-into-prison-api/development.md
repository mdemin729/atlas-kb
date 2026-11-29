---
title: Development and deployment
summary: How to build, run locally, lint, test and deploy (GitHub Actions to Helm on dev, preprod and prod) the service.
order: 50
sources:
  - README.md
  - build.gradle.kts
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-welcome-people-into-prison-api/values.yaml
  - helm_deploy/values-prod.yaml
  - src/main/resources/application-dev.yml
  - docker-compose.yml
---

# Development and deployment

## Tooling
- Kotlin 2.4 on JVM 25 (`jvmToolchain(25)`), Gradle with the `uk.gov.justice.hmpps.gradle-spring-boot` plugin, Kover for coverage.
- Spring Boot with JPA, WebFlux `WebClient`, Security OAuth2 resource server/client, Flyway, PostgreSQL driver, springdoc OpenAPI.
- Tests: Wiremock, ArchUnit, H2, `spring-security-test`, jjwt (to mint test tokens).

## Run locally
Run `App.kt` with the `dev` profile (the README names `WelcomeToPrisonApi.kt`, which does not exist; the entry point is `src/main/kotlin/uk/gov/justice/digital/hmpps/App.kt`). `application-dev.yml` expects local stand-ins: BASM `localhost:9004`, auth `localhost:8090/auth`, prison-api `8082`, prison-register `9006`, prisoner-search `8093`, manage-users `9007`, and Postgres `localhost:5431` (`docker-compose.yml` is the likely source for the database; not verified in detail). JWTs are verified with `local-public-key.pub`.

## Commands
- `./gradlew ktlintFormat` lint/format
- `./gradlew test` tests
- `./gradlew koverHtmlReport` coverage

## CI/CD
`.github/workflows/pipeline.yml` (shared workflows from `ministryofjustice/hmpps-github-actions@v2`): helm lint for dev/preprod/prod, Gradle verify with Postgres 16 and localstack, then on `main` a multi-platform Docker image to `ghcr.io/ministryofjustice/hmpps-welcome-people-into-prison-api`, then sequential deploys dev → preprod → prod. Separate workflows run CodeQL, OWASP, Snyk and Veracode scans.

## Deployment configuration
Helm chart `helm_deploy/hmpps-welcome-people-into-prison-api` (generic-service), productId `DPS046`, 4 replicas, `-Xmx512m`, service account `hmpps-welcome-to-prison`, ingress allowlist `internal`. Prod host: `welcome-api.prison.service.justice.gov.uk`. Secrets come from Kubernetes secrets `hmpps-welcome-people-into-prison-api` and `rds-postgresql-instance-output`. Env-specific upstream URLs are in `helm_deploy/values-*.yaml`. Prometheus alerts via `generic-prometheus-alerts`. Health: `/health` (components `prisonApi`, `prisonRegisterApi`, `prisonerSearchApi`, `basmApi`, `manageUsersApi`), `/info`, `/ping`.
