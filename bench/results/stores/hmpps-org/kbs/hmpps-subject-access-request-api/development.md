---
title: Development
summary: How to build, test, run locally, configure and deploy (Helm, GitHub Actions to dev/preprod/prod) the SAR API; tooling and repo conventions.
order: 70
sources:
  - README.md
  - AGENTS.md
  - build.gradle.kts
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-subject-access-request-api/values.yaml
  - helm_deploy/values-prod.yaml
---

# Development

## Tooling

- Java 25 (`.java-version`, `kotlin { jvmToolchain(25) }`), Kotlin 2.4, Gradle wrapper (`./gradlew`), Gradle plugin `uk.gov.justice.hmpps.gradle-spring-boot`.
- PostgreSQL for dev/prod; H2 for tests; Docker and docker-compose for local dependencies (`docker-compose.yml`, `docker-compose-local.yml`, `docker-compose-test.yml`).
- Tests: JUnit 5, Mockito, Spring Security test, WireMock standalone, `hmpps-kotlin-spring-boot-starter-test`.

## Commands

```bash
./gradlew clean build -x test     # build
./gradlew test                    # tests
./gradlew dependencyUpdates --warning-mode all
./gradlew clean dependencyCheckAnalyze --info   # OWASP
```

`AGENTS.md` instructs not to run any ktlint Gradle task (`ktlintCheck`, `ktlintFormat`) in this repository.

## Running locally

1. `docker-compose up -d` to start local dependencies.
2. Put `API_CLIENT_ID` / `API_CLIENT_SECRET` (from the dev Kubernetes secrets) into the `hmpps-auth` section of `application-local.yaml`; the file is not in the repository.
3. Run with Spring profile `local`.

Default URLs in `application.yml` point at localhost ports (auth 9090, document storage 4040, user/locations APIs 8082-8087); `prison-register` defaults to the real hostname. Profile `dev` loads `application-dev.yml`; `test` activates `stdout` logging.

## Configuration

Key settings in `src/main/resources/application.yml`:

| Area | Keys |
|---|---|
| Upstream URLs | `hmpps-auth.url`, `document-storage.url`, `prison-register.url`, `nomis-user-roles-api.url`, `sar-and-delius-api.url`, `external-users-api.url`, `locations-api.url`, `nomis-mappings-api.url`, `manage-users-api.url`, `G1-api.url` .. `G3-api.url` |
| Limits | multipart 50 MB; `api.timeout` 20 s; long timeout 300 s for document/user clients (note the long-timeout property reuses the key `api.timeout`, so overriding it changes both) |
| Jobs and alerts | `application.archive-requests`, `application.delete-archives`, `application.template-version-health`, `application.alerts.*` |
| Feature flags | `application.dev-tools.enabled`, `application.template-version-health.enabled`, `application.alerts.template-health.enabled`, `slack.bot.team-notifications-enabled.*` |
| Notify | `application.notify.*.template` IDs; email lists from secrets |

Secrets are injected from Kubernetes secrets named in `helm_deploy/hmpps-subject-access-request-api/values.yaml` (`hmpps-subject-access-request-api`, `...-client-creds`, `...-application-insights`, `rds-instance-output`, `service-urls`).

## CI/CD and deployment

`.github/workflows/pipeline.yml` ("test, build, deploy"), using shared workflows in `ministryofjustice/hmpps-github-actions`:

1. `helm_lint` for dev, preprod, prod.
2. `gradle_verify`: `./gradlew assemble check` with a Postgres 18 service container (db `sar-db`), Java 25.
3. On `main`: `build` the Docker image to `ghcr.io/ministryofjustice/hmpps-subject-access-request-api` (SBOM, signed), then `deploy_dev` then `deploy_preprod` then `deploy_prod` (Helm, 5 min timeout).

Other workflows: CodeQL actions scan, OWASP, Snyk, Veracode pipeline and policy scans, deploy-to-env (manual), cancel outdated workflows.

Helm: chart `helm_deploy/hmpps-subject-access-request-api` (product id `DPS083`, 4 replicas, 1 Gi request / 1536 Mi limit, port 8080, ingress allowlist `internal`). Per-environment hosts and upstream URLs are in `helm_deploy/values-{dev,preprod,prod}.yaml`; prod ingress host is `subject-access-request-api.hmpps.service.justice.gov.uk`.

## Conventions

Package-by-layer, constructor injection (also in integration tests), tests mirror main packages under `src/test/kotlin`, nested integration tests keep `Security`, `Validation`, `HappyPath` groups and OAuth2 propagation tests assert the exact header `Bearer ABCDE` (`AGENTS.md`). Test sources were not inspected for this wiki.
