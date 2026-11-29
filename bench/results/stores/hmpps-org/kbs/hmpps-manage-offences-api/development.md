---
title: Development and deployment
summary: How to build, test, run locally, configure and deploy hmpps-manage-offences-api (Gradle, JDK 25, Docker Compose, GitHub Actions to dev/preprod/prod via Helm).
order: 60
sources:
  - README.md
  - build.gradle.kts
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-manage-offences-api/values.yaml
  - src/main/resources/application.yml
---

# Development and deployment

## Tooling

JDK (Kotlin `jvmToolchain(25)` in `build.gradle.kts`; the README still says JDK 21+), Gradle with plugin `uk.gov.justice.hmpps.gradle-spring-boot`, Docker and docker-compose. Tests use JUnit 5, WireMock (stubbed prison-api/SDRS/auth), Testcontainers PostgreSQL and `spring-boot-starter-flyway-test`. `AWS_REGION=eu-west-1` is set for tests.

## Commands

| Task | Command |
|---|---|
| Test | `./gradlew test` |
| Lint | `./gradlew ktlintcheck` |
| Full check (CI) | `./gradlew assemble check` |
| OWASP scan | `./gradlew dependencyCheckAnalyze` |
| Local run | `docker compose -f docker-compose-test.yml pull`, `up --no-start`, `start hmpps-auth manage-offences-db`, then `./run-local.sh` |

For dev against the SDRS staging host the README explains importing its certificate into the Java truststore with `keytool` (`-cacerts`, alias `sdrs_staging_cert`).

## Configuration

Base config is `src/main/resources/application.yml`; environment-specific values are in `helm_deploy/values-{dev,preprod,prod}.yaml` (`HMPPS_AUTH_URL`, `API_BASE_URL_SDRS`, `API_BASE_URL_PRISON_API`). Secrets come from Kubernetes secrets listed under `namespace_secrets` in `helm_deploy/hmpps-manage-offences-api/values.yaml`: `hmpps-manage-offences-api` (client id/secret, App Insights key), `rds-instance-output` (DB), `hmpps-domain-events-topic` (SNS ARN), `digital-prison-reporting` (DPR user). Swagger UI and API docs are disabled by default and enabled by Helm env `SPRINGDOC_*`. Actuator exposes only `health` and `info` at `/`.

## CI/CD

`.github/workflows/pipeline.yml`: helm lint per environment, compute app version, `gradle_localstack_postgres_verify` (Postgres 18, LocalStack 3, Java 25), then on `main` build a multi-platform image pushed to `ghcr.io/ministryofjustice/hmpps-manage-offences-api`, and deploy dev, then preprod, then prod using shared workflows from `ministryofjustice/hmpps-github-actions`. Separate workflows run CodeQL, OWASP, Snyk and Veracode scans. The app runs 4 replicas, product id `DPS074`, port 8080, `JAVA_OPTS=-Xmx512m`; ingress allow-lists Analytical Platform IPs plus the internal group.
