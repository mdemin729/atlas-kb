---
title: Development and deployment
summary: How to build, run locally, test and deploy Launchpad Auth: Gradle/Java 25, docker-compose, profiles, GitHub Actions pipeline, Helm environments and required secrets.
order: 50
sources:
  - README.md
  - build.gradle.kts
  - docker-compose.yml
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-launchpad-auth/values.yaml
  - helm_deploy/values-prod.yaml
  - src/main/resources/application-dev.yml
---

# Development and deployment

## Tooling

- Kotlin 2.4 / Spring Boot via the `uk.gov.justice.hmpps.gradle-spring-boot` plugin; JVM toolchain 25 (`build.gradle.kts`). The README still says Java 19, which is outdated.
- PostgreSQL (docker-compose uses Postgres 15.4 per the README), Docker.
- Tests: Spring Boot test, Testcontainers PostgreSQL, WireMock, swagger-parser (`src/test/kotlin`).

## Run locally

README approach: obtain secrets from the `hmpps-launchpad-auth-dev` Kubernetes namespace, then
```
AZURE_TENANT_ID=XXX AZURE_CLIENT_ID=XXX DB_ENDPOINT=localhost:5432 DB_NAME=launchpad DB_PASSWORD=password DB_USERNAME=postgres ./gradlew bootRun --args='--spring.profiles.active=dev'
```
`HMPPS_AUTH_CLIENT_ID`, `HMPPS_AUTH_CLIENT_SECRET`, `PRIVATE_KEY`, `PUBLIC_KEY`, `KID` and `DB_SSL_MODE` are also referenced by `application.yml`, so they must be set too. Alternatively put a `dev.env` file in the root (not committed) and run `docker-compose up`; the service listens on 8080.

## Configuration and profiles

`application.yml` holds defaults; `application-{dev,staging,preprod,prod}.yml` set `launchpad.auth.iss-url`, `azure.launchpad-redirectUri`, `hmpps.auth.url`, `hmpps.prison-api.url`, token lifetimes and (dev) the Flyway location. Helm sets `SPRING_PROFILES_ACTIVE` (`logstash` by default, `prod` in prod). Default token lifetimes: id 3600 s, access 3600 s, refresh 604800 s; dev uses 300/600/900 s. Supported prisons are configured in `launchpad.auth.agencies`; adding a prison requires a config change.

## CI/CD

`.github/workflows/pipeline.yml` (reusable workflows from `ministryofjustice/hmpps-github-actions@v2`):

1. `helm_lint` for dev, staging, preprod, prod; `gradle_verify` runs `./gradlew assemble check` on Java 25.
2. On `main`: build and push Docker image to `ghcr.io/ministryofjustice/hmpps-launchpad-auth` (SBOM, signed).
3. Deploy `dev`, then `staging` and `preprod` (both after dev), then `prod` (after preprod).

Other workflows: CodeQL actions scan, OWASP, Snyk, Veracode pipeline and policy scans. `renovate.json` manages dependency updates.

## Deployment

Helm chart `helm_deploy/hmpps-launchpad-auth` (uses `generic-service`, `generic-prometheus-alerts`), 4 replicas, port 8080, `JAVA_OPTS=-Xmx512m`, ModSecurity enabled on ingress with `/v1/admin/` blocked. Namespace secrets: `hmpps-launchpad-auth`, `hmpps-launchpad-auth-application-insights`, `rds-postgresql-instance-output`. Two CronJob templates schedule the purge endpoints. Environment values: `helm_deploy/values-{dev,staging,preprod,prod}.yaml`.
