---
title: Development, build and deployment
summary: Tooling, local run, tests, CI/CD pipeline, Helm deployment and configuration for the Book a Video Link API.
order: 70
sources:
  - README.md
  - build.gradle.kts
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-book-a-video-link-api/values.yaml
  - docker-compose.yml
---

# Development, build and deployment

## Tooling

JDK 25 (`kotlin { jvmToolchain(25) }`), Kotlin, Gradle wrapper, Docker and docker-compose. Plugin `uk.gov.justice.hmpps.gradle-spring-boot` provides the HMPPS Spring Boot defaults; ktlint is configured and excludes generated sources.

## Build and run

```
docker-compose up --remove-orphans   # PostgreSQL (and LocalStack via docker-compose-localstack.yml)
./gradlew clean build
./run-local.sh                       # sets profiles, port, DB properties
```

`.env` in the repo root needs `SYSTEM_CLIENT_ID` and `SYSTEM_CLIENT_SECRET` (from the dev namespace) and optionally `NOTIFY_API_KEY` to enable GOV.UK Notify (startup logs "Gov Notify emails are enabled"). Profiles: `local`, `localstack`, `dev`, `preprod` (files `src/main/resources/application-*.yml`); deployed pods use `SPRING_PROFILES_ACTIVE=logstash` plus the environment profile.

Kotlin compilation depends on the four OpenAPI model generation tasks (`buildLocationsInsidePrisonApiModel` etc.), generating into `build/generated/*`.

## Tests

- `./gradlew test` runs unit tests and excludes `*.integration.*`.
- `./gradlew integrationTest` runs `*.integration.*` with Testcontainers (PostgreSQL, LocalStack), WireMock for downstream APIs, 2 GB heap.
- SAR template changes: regenerate the expected report by running `SubjectAccessRequestIntegrationTest` with `SAR_GENERATE_ACTUAL=true`, then rename the produced `.log` file into `src/test/resources/sar` (see README).

## CI/CD

`.github/workflows/pipeline.yml`: helm lint (dev, preprod, prod) -> `gradle assemble check` (Java 25) -> integration tests (Postgres 16, LocalStack 3 with sqs,sns) -> docker build to `ghcr.io/ministryofjustice/hmpps-book-a-video-link-api` (main only) -> deploy dev -> preprod -> prod using shared `ministryofjustice/hmpps-github-actions` workflows. Additional workflows run OWASP, Snyk and Veracode scans.

## Deployment configuration

Helm chart in `helm_deploy/hmpps-book-a-video-link-api` using the HMPPS `generic-service` chart; per-environment overrides in `helm_deploy/values-{dev,preprod,prod}.yaml` (downstream base URLs, ingress host, resources). Product id `DPS093`; service account `hmpps-book-a-video-link`; `JAVA_OPTS=-Xmx512m`. Prometheus alerts watch the `hmpps_book_a_video_link_domain_queue` and `..._domain_dlq` queues. Prod enables `postgresDatabaseRestore` (restore from the preprod database).
