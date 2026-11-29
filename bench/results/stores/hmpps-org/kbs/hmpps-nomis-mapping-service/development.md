---
title: Development and deployment
summary: How to build, run, test and deploy the mapping service - Gradle/JDK 25, local Postgres and hmpps-auth via docker-compose, CI pipeline, Helm values and environments.
order: 50
sources:
  - README.md
  - build.gradle.kts
  - docker-compose.yml
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-nomis-mapping-service/values.yaml
  - helm_deploy/values-dev.yaml
  - src/main/resources/application-dev.yml
---

# Development and deployment

## Tooling

- Kotlin 2.4.x, JVM toolchain 25 (`build.gradle.kts`), Gradle with the plugin `uk.gov.justice.hmpps.gradle-spring-boot`.
- Build: `./gradlew build`. CI runs `./gradlew assemble check`.
- Tests use Testcontainers PostgreSQL (`testcontainers-postgresql`), `hmpps-kotlin-spring-boot-starter-test`, `reactor-test`, `kotlinx-coroutines-test`, Awaitility and `swagger-parser`. Per the README, a Postgres database is created automatically unless one is already running; to run one yourself use the `mapping-db` service in `docker-compose.yml`.

## Running locally

1. Start dependencies: `docker compose up mapping-db hmpps-auth` (Postgres 18 on 5432, `hmpps-auth` on 9090).
2. Run the app with profile `dev` (`SPRING_PROFILES_ACTIVE=dev`). `src/main/resources/application-dev.yml` sets port 8084, auth at `http://localhost:9090/auth`, Postgres `localhost:5432/mapping` (user/password `mapping`, SSL disabled), Swagger UI and API docs enabled, and the visit-balance cron to weekdays 08:00.
3. Check `/health`; browse `/swagger-ui/index.html`. The README says port 8080; with the `dev` profile the configured port is 8084, and the compose service maps 8081 to 8080.

## Configuration

| Setting | Where | Notes |
|---|---|---|
| `api.base.url.hmpps-auth` | `application.yml` / env `API_BASE_URL_HMPPS_AUTH` | JWKS source |
| `DATABASE_ENDPOINT`, `DATABASE_NAME` | env (from secret `dps-rds-instance-output`) | Used by both R2DBC and Flyway URLs |
| `SPRING_R2DBC_USERNAME/PASSWORD`, `SPRING_FLYWAY_USER/PASSWORD` | env (secret) | |
| `visit-balance-adjustment.expiry.days` / `.schedule.cron` | `application.yml` | 28 days, `0 0 2 * * *` |
| `casenotes.average-case-notes-per-prisoner`, `csras.average-per-prisoner`, `bed-assignments.average-per-prisoner`, `transactions.average-transactions-per-prisoner` | `application.yml` | Estimates (134, 4, 10, 850); their consumers were not traced |
| `spring.data.web.pageable.max-page-size` | `application.yml` | 20000 |
| `springdoc.*.enabled` | `application.yml` (false), dev overrides (true) | API docs off outside dev |

## CI/CD

`.github/workflows/pipeline.yml`: `helm_lint` (dev, preprod, prod) and `app_version`, then `gradle-verify` (Postgres 18 service, Java 25), then on `main` only `build` (Docker image to `ghcr.io/ministryofjustice`, SBOM, signed), followed by sequential `deploy_dev` -> `deploy_preprod` -> `deploy_prod` using shared workflows from `ministryofjustice/hmpps-github-actions`. Security scans live in `security_owasp.yml`, `security_snyk_scan.yml`, `security_codeql_actions_scan.yml` and the Veracode workflows.

## Deployment

- Helm chart `helm_deploy/hmpps-nomis-mapping-service` (generic-service); per-environment overrides in `helm_deploy/values-{dev,preprod,prod}.yaml`. Product id `DPS060`, 4 replicas by default (2 in dev), 100m/640Mi requests, 2 CPU/2Gi limits, ingress allow-list group `internal`.
- Dev host: `nomis-sync-prisoner-mapping-dev.hmpps.service.justice.gov.uk`. Preprod and prod hosts were not read.
- Prometheus alerts via `generic-prometheus-alerts`; dev RDS alert database labelled "Nomis mapping".
