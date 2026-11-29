---
title: Development and deployment
summary: How to build, run locally, test and deploy hmpps-person-location-api - Gradle, Docker Compose, Testcontainers, GitHub Actions pipeline and Helm environments.
order: 80
sources:
  - build.gradle.kts
  - docker-compose.yml
  - Dockerfile
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-person-location-api/values.yaml
  - helm_deploy/values-dev.yaml
  - src/test/resources/application-test.yml
  - README.md
---

# Development and deployment

## Tooling

- Kotlin 2.4 on JDK 25 (`jvmToolchain(25)`, `.java-version`), Gradle wrapper, plugin `uk.gov.justice.hmpps.gradle-spring-boot`.
- Spring Boot with JPA/Hibernate + Envers, Flyway, WebClient, springdoc, `hmpps-sqs-spring-boot-starter`.
- The README is largely generic template text from the HMPPS Kotlin template; trust the code over it (it still says "Template github repo").

## Run locally

1. `docker compose up` starts `localstack` (image `ministackorg/ministack`, port 4566) and Postgres `person-location-db` (port 5432, db `person_location`). Note `docker-compose.yml` does not run HMPPS Auth despite the README.
2. Run the app from the IDE or Gradle with the `dev` profile. `application-dev.yml` points to the dev HMPPS Auth and prisoner-nomis-migration URLs, so you need `client.id`/`client.secret` and `db.*` values (`DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASS`) plus `hmpps.sqs` settings supplied locally; they are not set in the repo for `dev`.
3. Docker image: build jars with `./gradlew clean assemble`, copy `build/libs/*.jar` to the repo root, `docker build` with `GIT_REF`, `GIT_BRANCH`, `BUILD_NUMBER` args (`Dockerfile`).

## Tests

`./gradlew check`. Integration tests (`src/test/kotlin/.../integration`) extend `IntegrationTest`, using Testcontainers (`PostgresContainer`, `LocalStackContainer` for SNS/SQS) and WireMock servers for HMPPS Auth (`HmppsAuthMockServer`, port 8090) and NOMIS migration (`NomisMigrationMockServer`, port 9990). Config is `src/test/resources/application-test.yml` (random queue names, `domain-events.poll-interval: PT0s`). Test areas: period/timeline retrieval, sync/resync/reconciliation, merge and booking moved, interval refresh, resource security and OpenAPI docs.

## CI/CD

`.github/workflows/pipeline.yml`: `helm_lint` (dev, preprod, prod) and `gradle_verify` (`./gradlew assemble check`, Java 25) on every push; on `main` the image is built and pushed to `ghcr.io/ministryofjustice` (SBOM, signed), then deployed to `dev` and `preprod` in parallel and to `prod` after both. Shared workflows come from `ministryofjustice/hmpps-github-actions`. Other workflows: Snyk, OWASP, CodeQL for actions, Veracode pipeline and policy scans.

## Environments and configuration

| Env | Host | Notes |
|---|---|---|
| dev | `person-location-api-dev.hmpps.service.justice.gov.uk` | Swagger UI enabled; `SPRING_PROFILES_ACTIVE: dev` |
| preprod / prod | see `helm_deploy/values-preprod.yaml`, `values-prod.yaml` | Not reviewed in detail |

Base chart (`helm_deploy/hmpps-person-location-api/values.yaml`): 2 replicas, `-Xmx512m`, memory limit 1280Mi, ingress with H2C backend and HSTS, productId `DPS037`, scheduled downtime (shut down 21:30, start 06:30 Europe/London on weekdays), Application Insights (`applicationinsights.json`) and Sentry. Secrets are injected from Kubernetes secrets listed in [Interfaces](interfaces.md).
