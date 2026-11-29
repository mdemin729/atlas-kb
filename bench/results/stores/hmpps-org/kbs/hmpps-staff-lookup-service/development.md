---
title: Development and deployment
summary: How to build, test, lint, configure and deploy hmpps-staff-lookup-service via Gradle, Docker Compose, GitHub Actions and Helm.
order: 50
sources:
  - README.md
  - build.gradle.kts
  - docker-compose.yml
  - .github/workflows/pipeline.yml
  - helm_deploy/values-dev.yaml
---

# Development and deployment

## Build and test

- Kotlin 2.3 on Java 21 toolchain, Spring Boot via the `uk.gov.justice.hmpps.gradle-spring-boot` plugin (`build.gradle.kts`).
- Tests need Postgres: `docker compose up -d` then `./gradlew clean check` (README). Tests use MockServer for Graph and `jjwt` to mint tokens; `maxParallelForks = 1`.
- Formatting: ktlint 1.5.0; `./gradlew ktlintApplyToIdea addKtlintFormatGitPreCommitHook`.
- Default local DB config: `localhost:5432`, db/user/password `postgres` (`application.yml`). Note the R2DBC config sets `ssl: true` with `sslRootCert` at `/home/appuser/.postgresql/root.crt`; test profile overrides live in `src/test/resources/application-test.yml`.

## CI/CD

`.github/workflows/pipeline.yml`: helm lint (dev, preprod, prod) → `gradle_verify` (Postgres 15 service) → on `main` Docker build to `ghcr.io/ministryofjustice/hmpps-staff-lookup-service` (SBOM, signed) → deploy dev → preprod → prod using shared `ministryofjustice/hmpps-github-actions` workflows. Extra workflows: CodeQL, OWASP dependency check, Snyk, Veracode. Renovate keeps dependencies updated (`renovate.json`).

## Deployment

Helm chart `helm_deploy/hmpps-staff-lookup-service` wraps the HMPPS `generic-service` chart. Defaults: 4 replicas, port 8080, `JAVA_OPTS=-Xmx512m`, profile `logstash`. Dev overrides to 2 replicas with scheduled downtime and business-hours alerts. Hosts: `hmpps-staff-lookup-service-dev.hmpps.service.justice.gov.uk`, `hmpps-staff-lookup-service.hmpps.service.justice.gov.uk` (prod). The `refresh-cronjob` template runs `curl -XPOST http://hmpps-staff-lookup-service/admin/refresh-staffs` with `concurrencyPolicy: Forbid`. Secrets are listed in [interfaces](interfaces.md).
