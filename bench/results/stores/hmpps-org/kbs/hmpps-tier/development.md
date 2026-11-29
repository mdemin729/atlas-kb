---
title: Development
summary: How to build, run locally, test and deploy hmpps-tier - Gradle, Docker Compose with localstack, Cucumber tests, GitHub Actions pipeline and Helm environments.
order: 60
sources:
  - README.md
  - build.gradle.kts
  - .github/workflows/pipeline.yml
  - helm_deploy/values-dev.yaml
  - helm_deploy/hmpps-tier/values.yaml
  - docker-compose.yml
---

# Development

## Tooling

Java 25 toolchain, Kotlin 2.4, Gradle wrapper, Docker. Gradle plugin `uk.gov.justice.hmpps.gradle-spring-boot`. ktlint is disabled in favour of IntelliJ formatting.

## Run locally

| Mode | Command |
|---|---|
| Against AWS dev queues, in-memory DB | export AWS credentials (`cloud-platform decode-secret ...` in `README.md`), then `./gradlew bootRun` (sets profiles `dev,docker`) |
| All dependencies in Docker | `docker compose up -d`, then run with `SPRING_PROFILES_ACTIVE=dev,localstack,docker`; seed data supports CRN X320741 |

Requests need an HMPPS Auth JWT with the roles in [Interfaces](interfaces.md). Swagger UI: `/swagger-ui.html`. Default port 8080.

## Test

- `docker compose up localstack postgres -d` then `./gradlew check` (unit, integration; `check` is finalized by the `cucumber` task).
- `./gradlew cucumber` runs Cucumber features (cannot be run from IntelliJ). Tag `@single` plus `args("--include-tag", "single")` to run one scenario.
- JaCoCo requires 80% line and complexity coverage, excluding `config`, `cronjob`, `domain`.
- Test libs: MockServer, springmockk, Awaitility, Cucumber.

## CI/CD

`.github/workflows/pipeline.yml`: helm lint (dev, preprod, prod) → `gradle_verify` (Java 25, localstack 4, postgres 16) → Docker build to `ghcr.io/ministryofjustice/hmpps-tier` on `main` (SBOM, signed) → deploy dev → preprod → prod using shared `ministryofjustice/hmpps-github-actions` workflows. Other workflows: Dependabot, code formatting, Snyk and Veracode scans.

## Deployment configuration

Helm chart `helm_deploy/hmpps-tier` with per-environment overrides `helm_deploy/values-{dev,preprod,prod}.yaml` (hostnames, upstream URLs, allowlists, recalculation schedule). Spring profiles in cluster: `aws,logstash,postgres,stdout`. Secrets come from Kubernetes secrets listed in `namespace_secrets`. Observability: Application Insights (`applicationinsights.json`), Sentry, Prometheus alerts on SQS age.
