---
title: Development and deployment
summary: How to build, test, run locally, and how the CI pipeline and Helm deploy the Health and Medication API through dev, preprod and production.
order: 50
sources:
  - readme/build_test_run.md
  - readme/sar.md
  - build.gradle.kts
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-health-and-medication-api/values.yaml
  - helm_deploy/values-development.yaml
  - docker-compose.yml
---
# Development and deployment

## Tooling

Kotlin 2.4.21, Java toolchain 25, Gradle with the `uk.gov.justice.hmpps.gradle-spring-boot` plugin (also provides ktlint tasks). Tests use Testcontainers (PostgreSQL, LocalStack), WireMock, MockK, and the HMPPS SAR test support library.

## Commands

| Task | Command |
|---|---|
| Build | `./gradlew clean build -x test` |
| Test | `./gradlew test` (JaCoCo report follows) |
| Lint | `./gradlew ktlintCheck` / `ktlintFormat` |
| Run locally | `docker compose up health-and-medication-data-db localstack`, then `./gradlew bootRun --args='--spring.profiles.active=dev'` |
| Init DB for SchemaSpy | `./gradlew initialiseDatabase` |
| Regenerate SAR reference files | `SAR_GENERATE_ACTUAL=true ./gradlew test --tests "uk.gov.justice.digital.hmpps.healthandmedication.sar.SubjectAccessRequestIntegrationTest"` |

The `dev` profile (`application-dev.yml`) points at the dev HMPPS Auth, Prisoner Search and Prison API, a local Postgres on port 9432, and LocalStack on port 4567 (queue `domain-events-queue`, topic `hmpps-event-topic`). Swagger UI is on only in dev.

## CI/CD

`.github/workflows/pipeline.yml`: helm lint (development, preprod, production) and `gradle-verify` (`assemble check` with Postgres 17) on every push; on `main` additionally SchemaSpy, Docker build to `ghcr.io/ministryofjustice/hmpps-health-and-medication-api` (SBOM, signed), then sequential deploy to development, preprod, production via shared `ministryofjustice/hmpps-github-actions` workflows. Security scans: CodeQL, OWASP, Snyk, Veracode.

## Deployment configuration

Helm chart `helm_deploy/hmpps-health-and-medication-api` with per-environment `values-development.yaml`, `values-preprod.yaml`, `values-production.yaml`. Base: 4 replicas, port 8080, service account `health-and-medication-api-sa`, product id `DPS013`, secrets from namespace secrets (see [Interfaces](interfaces.md)). Development: 2 replicas, host `health-and-medication-api-dev.hmpps.service.justice.gov.uk`, `EVENTS_PUBLISH=true`, scheduled downtime weekdays 21:30–06:30 UTC. Preprod and production values were not inspected.
