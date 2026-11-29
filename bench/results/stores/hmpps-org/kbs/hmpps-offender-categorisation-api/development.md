---
title: Development and deployment
summary: Build, local run, tests, CI/CD pipeline, Helm deployment, environments, secrets and cron schedules for hmpps-offender-categorisation-api.
order: 60
sources:
  - README.md
  - build.gradle.kts
  - Dockerfile
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-offender-categorisation-api/values.yaml
  - helm_deploy/values-dev.yaml
  - docker-compose.yml
  - src/main/resources/application.yml
---

# Development and deployment

## Build and run

- Gradle Kotlin DSL with the `uk.gov.justice.hmpps.gradle-spring-boot` plugin (11.1.0); Kotlin 2.4.x, JVM toolchain 25. Use `./gradlew build` / `./gradlew test`.
- Local run (from `README.md`): start the `form-builder` Postgres and localstack from the Offender Categorisation project (`docker-compose.yml` here also exists), set `DB_SERVER=localhost`, `DB_NAME=form-builder`, `DB_USER=form-builder`, `DB_PASS=form-builder`, activate profile `local`, and set `api.client.admin.id` / secret. `localstack/setup-all.sh` creates the S3 bucket and uploads a sample VIPER CSV.
- Profile groups: `dev` and `test` include `localstack`; deployed pods use `logstash,s3` (`values.yaml`).
- Tests use JUnit, Mockito-Kotlin, WireMock, Testcontainers (Postgres, LocalStack) and H2 (`build.gradle.kts`); the README says they run out of the box.
- Docs: Swagger UI at `/swagger-ui/index.html`; health at `/health`.

## CI/CD (`.github/workflows/pipeline.yml`)

1. `helm_lint` for dev, preprod, prod.
2. `kotlin_validate` runs Gradle verify with Postgres 16 (`form-builder`) and LocalStack 3 (sqs, sns, s3), Java 25.
3. `build` pushes an image to `ghcr.io/ministryofjustice/hmpps-offender-categorisation-api` on `main` (or `develop`).
4. Deploy: `deploy_preprod` then `deploy_prod` on `main`; `deploy_dev` runs only for branch `develop`.

Additional workflows: CodeQL actions scan, OWASP, Snyk, Veracode pipeline/policy scans. `renovate.json` manages dependency updates.

## Container

Multi-stage `Dockerfile`: builds with `eclipse-temurin:25-jdk`, runs on `hmpps-eclipse-temurin:25-jre-jammy` with the Application Insights Java agent and an RDS CA cert.

## Deployment config

Helm chart `helm_deploy/hmpps-offender-categorisation-api` (generic-service), productId `DPS006`, port 8080, 1000Mi memory, `-Xmx512m`. Per-environment files `values-dev|preprod|prod.yaml` set ingress host and upstream URLs.

| Secret (k8s) | Env vars |
|---|---|
| `hmpps-offender-categorisation-api` | `APPINSIGHTS_INSTRUMENTATIONKEY`, `API_CLIENT_ADMIN_ID`, `API_CLIENT_ADMIN_SECRET` |
| `dps-rds-instance-output` | `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASS` |
| `domain-events-offender-categorisation-api-queue` / `-dlq` | `HMPPS_SQS_QUEUES_DOMAINEVENTSQUEUE_QUEUE_NAME` / `_DLQ_NAME` |
| `risk-profiler-s3-bucket-output` | `S3_BUCKET_NAME` |

Upstream URL variables (set per env): `HMPPS_AUTH_URL`, `HMPPS_AUTH_TOKEN_URL`, `PRISONER_SEARCH_API_ENDPOINT_URL`, `INCIDENT_API_ENDPOINT_URL`, `PRISON_API_ENDPOINT_URL`, `MANAGE_ADJUDICATIONS_API_ENDPOINT_URL`, `ASSESS_RISKS_AND_NEEDS_API_ENDPOINT_URL`, `MANAGE_OFFENCES_API_ENDPOINT_URL`, `PROBATION_SEARCH_API_ENDPOINT_URL`, `PRISONER_ALERTS_API_ENDPOINT_URL`, `PRISON_REGISTER_API_URL`.

Cron schedules (`values.yaml`): risk poll `15 2 * * *`, PRS eligibility report `0 0 1 * *`, released-with-active-categorisations report `0 6 1 * *`. In-process: VIPER import every 6h, S3 housekeeping daily.

Alerts: Prometheus alerts route to `dps-sed-alerts-nonprod` in dev and watch the domain events queue and DLQ (`values-dev.yaml`).
