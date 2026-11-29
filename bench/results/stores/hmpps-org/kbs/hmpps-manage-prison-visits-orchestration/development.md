---
title: Development and deployment
summary: How to build, test, run locally (dev profile, localstack SQS), configure and deploy the orchestration service via Gradle, Docker, Helm and GitHub Actions.
order: 50
sources:
  - README.md
  - build.gradle.kts
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-manage-prison-visits-orchestration/values.yaml
  - src/main/resources/application-dev.yml
---
# Development and deployment

## Build and test

| Task | Command |
|---|---|
| Build without tests | `./gradlew clean build -x test` |
| Tests | `./gradlew test` (heap 512m–2g; uses WireMock and Testcontainers localstack) |
| Lint | `./gradlew ktlintCheck`, `./gradlew ktlintFormat` |
| Dependency vulnerability scan | `./gradlew clean dependencyCheckAnalyze --info` |

Java/Kotlin toolchain 25 (`build.gradle.kts`); the Gradle plugin is `uk.gov.justice.hmpps.gradle-spring-boot`.

## Run locally

1. `cp example.env .env` and add the two client secrets (`SYSTEM_CLIENT_ID`, `SYSTEM_CLIENT_SECRET`).
2. Run with Spring profile `dev` (IDE with the `.env` file) or `docker-compose up -d`. This points at the dev-environment upstreams listed in `application-dev.yml`.
3. To use a local visit-scheduler, set `visit-scheduler.api.url` to `http://localhost:8081` in `application-dev.yml`.

The service listens on 8080; `/health`, `/info`, and in dev `/swagger-ui/index.html` and `/v3/api-docs?group=full-api`. Dev SQS uses the `localstack` provider (queues created automatically from `hmpps.sqs.queues`); the README documents `aws sqs send-message` commands against `http://localhost:4566` to simulate events.

## Configuration

Base URL properties: `visit-scheduler.api.url`, `prison.api.url`, `alerts.api.url`, `prisoner.search.url`, `prisoner-contact.registry.url`, `prison-register.api.url`, `prison-visit-booker-registry.api.url`, `visit-allocation.api.url`, `incentives.api.url`, `manage-users.api.url`, `hmpps.auth.url`, `gov-uk.api.url`. Other knobs: per-API timeouts (10s), `prisoner.profile.past-visits.duration-in-months` (P3M), `future-visits` (P12M), `feature.event.<eventType>`, `hmpps.sqs.enabled`. Per-environment values are in `helm_deploy/values-*.yaml`.

## CI/CD

`.github/workflows/pipeline.yml`: helm lint for dev/staging/preprod/prod, Gradle verify with localstack 4 on Java 25, Docker build pushed to `ghcr.io/ministryofjustice`, then deploy dev → staging → preprod → prod (preprod/prod only from `main`; prod posts a Slack notification). Reusable workflows come from `ministryofjustice/hmpps-github-actions`. Separate workflows run OWASP, Snyk, CodeQL and Veracode scans. Renovate manages dependency updates (`renovate.json`).

## Runtime

Helm: 4 replicas, port 8080, ingress allowlist group `internal`, JVM `-Xmx512m`, Application Insights via `applicationinsights.json`, egress through the Envoy proxy env vars. Secrets are Kubernetes secrets mapped in `values.yaml`.
