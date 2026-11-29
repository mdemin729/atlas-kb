---
title: Development, testing and deployment
summary: How to build, run and test the service locally (Java 25, Postgres auth-db, LocalStack SQS), the Spring profiles, the GitHub Actions pipeline and the Helm deployment to dev/stage/preprod/prod.
order: 60
sources:
  - README.md
  - AGENTS.md
  - build.gradle.kts
  - docker-compose.yml
  - docker-compose-test.yml
  - Dockerfile
  - src/main/resources/application.yml
  - src/main/resources/application-dev.yml
  - src/main/resources/application-local-postgres.yml
  - src/main/resources/application-auth-seed.yml
  - src/test/resources/application-test.yml
  - .github/workflows/pipeline.yml
  - .github/workflows/deploy_to_env.yml
  - helm_deploy/hmpps-external-users-api/values.yaml
  - helm_deploy/hmpps-external-users-api/Chart.yaml
---

# Development, testing and deployment

## Tooling

- **JDK 25.** `kotlin { jvmToolchain(25) }`, JVM target 25 (`build.gradle.kts`).
- **Gradle wrapper** with the `uk.gov.justice.hmpps.gradle-spring-boot` plugin (11.1.2). The plugin supplies Spring Boot, the dependency checks and the generated `gradle.properties` and `.snyk`.
- **Kotlin 2.4.21** with the Spring and serialization plugins.
- **Docker**, for Postgres 18 and LocalStack 4 (SQS).

## Build and test commands

| Task | Command |
|---|---|
| Build and verify | `./gradlew assemble check` (CI) |
| All tests | `./gradlew test` |
| One test class | `./gradlew test --tests "uk.gov.justice.digital.hmpps.externalusersapi.service.RoleServiceTest"` |
| Start test dependencies | `docker stop auth-db && docker rm auth-db && docker-compose -f docker-compose-test.yml up` |

`AGENTS.md` asks that ktlint tasks not be run in this repository and suggests `./gradlew assemble check -x ktlintCheck` for local verification.

`docker-compose-test.yml` starts `auth-db` (Postgres 18, db `auth-db`, user `admin`) on port 5432 and LocalStack with SQS on port 4566. The credentials in that file are local throwaway values.

## Spring profiles

| Profile | File | Effect |
|---|---|---|
| (default) | `application.yml` | Port 8080. R2DBC with SSL to `${SPRING_DATASOURCE_ENDPOINT}/${SPRING_DATASOURCE_NAME}`. Flyway off. Springdoc off. Actuator `health,info` at `/` |
| `dev` | `application-dev.yml` | Port 8088, hmpps-auth at `http://localhost:9090/auth`, LocalStack SQS with queue `audit-queue`, Swagger on |
| `local-postgres` | `application-local-postgres.yml` | R2DBC and Flyway against `localhost:5432/auth-db` without SSL, Flyway on |
| `auth-seed` | `application-auth-seed.yml` | Flyway locations include the `db/migration/dev/data` seed scripts |
| `localstack` | `application-localstack.yml` | LocalStack SQS with random audit queue and DLQ names |
| `test` | group in `application.yml` = `dev`, `auth-seed`, `local-postgres`, `localstack`, plus `src/test/resources/application-test.yml` | Reactive SQS API, trace-level R2DBC query logging, Swagger on |
| `logstash` | set by Helm | Logging format for Cloud Platform (`logback-spring.xml`) |

To run locally, `README.md` says that hmpps-auth must be running against the same local Postgres. External Users is then started with `dev,local-postgres`. `docker-compose.yml` shows a container variant that points at `hmpps-auth:8080` and `auth-db:5432`.

## Tests

- **Unit tests** (`*ControllerTest`, `*ServiceTest`, `security/MaintainUserCheckTest.kt`, `util/EmailHelperTest.kt`) mock collaborators with mockito-kotlin and need no Spring context.
- **Integration tests** (`*ControllerIntTest`, repository tests) extend `integration/IntegrationTestBase.kt`. They boot the app on a random port against real Postgres (Flyway plus seed data) and LocalStack. `helper/JwtAuthHelper.kt` signs tokens and `integration/wiremock/HmppsAuthMockServer.kt` stubs hmpps-auth.
- `resource/OpenApiDocsTest.kt` checks the generated OpenAPI document using `swagger-parser`.
- By convention, scenarios are grouped in JUnit 5 `@Nested inner class`es named after the operation (`AGENTS.md`).

## CI pipeline (`.github/workflows/pipeline.yml`)

```mermaid
flowchart LR
  push["push (any branch)"]
  lint["helm_lint<br/>dev/stage/preprod/prod"]
  ver["app_version"]
  verify["gradle_verify<br/>assemble check<br/>+ Postgres 18 + LocalStack SQS"]
  build["build<br/>docker image to ghcr.io<br/>(main only, SBOM, signed)"]
  dev["deploy_dev"]
  stage["deploy_stage<br/>(main only)"]
  pre["deploy_preprod"]
  prod["deploy_prod"]
  push --> lint
  push --> ver --> verify --> build
  build --> dev --> pre --> prod
  build --> stage
  lint --> dev
```

All jobs are reusable workflows from `ministryofjustice/hmpps-github-actions@v2`. Whether preprod and prod require manual approval is configured in GitHub environments, which this repository does not show. `deploy_to_env.yml` redeploys an existing version to a chosen environment by hand. The other workflows run security scans: CodeQL, OWASP dependency check, Snyk and Veracode (pipeline and policy).

## Container and deployment

- `Dockerfile`: a two-stage build on `ghcr.io/ministryofjustice/hmpps-eclipse-temurin:25-jre-jammy`. It extracts the Spring Boot layers and runs with the Application Insights Java agent (`-javaagent:agent.jar`) and `applicationinsights.json` or `applicationinsights.dev.json`.
- Helm chart `helm_deploy/hmpps-external-users-api` depends on `generic-service` 3.17 and `generic-prometheus-alerts` 2.1. It sets product id `DPS017`, service account `hmpps-external-users-api`, and an ingress restricted to the `internal` allowlist group.
- Secrets mounted as environment variables: `hmpps-external-users-api-application-insights`, `hmpps-auth-rds-instance-output` (the auth-db RDS instance) and `sqs-hmpps-audit-secret`.

| Environment | Host | Replicas | OAuth base |
|---|---|---|---|
| dev | `external-users-api-dev.hmpps.service.justice.gov.uk` | 2 | `http://hmpps-auth.hmpps-auth-dev.svc.cluster.local/auth` |
| stage | `external-users-api-stage.hmpps.service.justice.gov.uk` | 1 | `https://sign-in-stage.hmpps.service.justice.gov.uk/auth` |
| preprod | `external-users-api-preprod.hmpps.service.justice.gov.uk` | 4 (default) | `http://hmpps-auth.hmpps-auth-preprod.svc.cluster.local/auth` |
| prod | `external-users-api.hmpps.service.justice.gov.uk` | 4 (default) | `http://hmpps-auth.hmpps-auth-prod.svc.cluster.local/auth` |

Swagger UI is enabled in dev only (`SPRINGDOC_SWAGGER-UI_ENABLED` in `values-dev.yaml`): `https://external-users-api-dev.hmpps.service.justice.gov.uk/swagger-ui/index.html`.
