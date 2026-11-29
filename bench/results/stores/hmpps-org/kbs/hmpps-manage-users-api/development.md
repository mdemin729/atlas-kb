---
title: Development, testing and deployment
summary: Build and test (Gradle, Java 25, localstack, WireMock), local docker-compose stacks, configuration profiles, CI/CD pipeline and Helm deployment per environment.
order: 80
sources:
  - README.md
  - AGENTS.md
  - build.gradle.kts
  - Dockerfile
  - docker-compose.yml
  - docker-compose-test.yml
  - docker-compose-full.yml
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-manage-users-api/values.yaml
  - helm_deploy/values-dev.yaml
  - helm_deploy/values-prod.yaml
  - src/main/resources/application-dev.yml
  - src/main/resources/application-local-docker.yml
  - src/test/resources/application-test.yml
  - scripts/sync-user-emails/update-emails.sh
---

# Development, testing and deployment

## Tooling

- Kotlin 2.4 on **Java 25** (`kotlin { jvmToolchain(25) }` in `build.gradle.kts`). Uses the Gradle wrapper.
- Build plugin: `uk.gov.justice.hmpps.gradle-spring-boot` (11.1.2). It brings the HMPPS Spring Boot defaults, ktlint and OWASP dependency check (suppressions in `httpcore-dependency-check-suppress.xml`).
- Main libraries: `hmpps-kotlin-spring-boot-starter`, `hmpps-sqs-spring-boot-starter`, Spring Security OAuth2 resource server + client, WebFlux `WebClient`, Spring Data JPA + Flyway, springdoc, GOV.UK Notify client, Guava, commons-csv.

## Build and test

| Task | Command |
|---|---|
| Build without checks | `./gradlew assemble` |
| Full build | `./gradlew build` (README); CI runs `./gradlew assemble check` |
| Tests | `./gradlew test` |
| Single class | `./gradlew test --tests "uk.gov.justice.digital.hmpps.manageusersapi.service.UserServiceTest"` |
| ktlint hook | `./gradlew addKtlintFormatGitPreCommitHook` (README) |

`AGENTS.md` tells automated agents not to run any ktlint task, including `check`.

The full test suite needs **localstack SQS**: `docker-compose -f docker-compose-test.yml up -d localstack`. CI starts it with `localstack-services: sqs`. The `test` profile (`src/test/resources/application-test.yml`) uses in-memory H2 in PostgreSQL mode, random queue names, a Notify test key and WireMock ports (Auth 8090, NOMIS 8093, external-users 8098, Delius 8099). Integration tests extend `integration/IntegrationTestBase.kt` and use the `NomisApiMockServer`, `HmppsAuthMockServer`, `ExternalUsersApiMockServer` and `DeliusApiMockServer` WireMock servers. Test classes mirror the main package and class names, and test names are backtick sentences.

## Running locally

| Option | How |
|---|---|
| App only | Profile `dev` (`application-dev.yml`): port 9091, Postgres `localhost:5433/manage-users-db`, Auth `localhost:9090`, NOMIS `8082`, external-users `8088`, Delius `8099`, localstack SQS, Swagger on |
| Dependencies for dev | `docker-compose -f docker-compose-test.yml up -d` starts `manage-users-db` (postgres:18 on 5433) and `localstack` |
| Whole stack | `docker-compose -f docker-compose-full.yml up -d` starts `hmpps-auth`, `auth-db`, `hmpps-external-users-api`, `nomis-user-roles-api`, `wiremock` (Delius mock from `wiremock/mappings/delius.json`) and this API with profiles `dev,local-docker` on host port 9091 |
| Image only | `docker-compose.yml` runs `ghcr.io/ministryofjustice/hmpps-manage-users-api:latest` on 8081 |

The `local-docker` profile (`application-local-docker.yml`) points at the compose hostnames `hmpps-auth:8080`, `nomis-user-roles-api:8080`, `hmpps-external-users-api:8080` and `wiremock:8080/delius`.

## Configuration profiles

| Profile | Effect |
|---|---|
| (base) `application.yml` | Ports, actuator, Flyway, SQS queue ids, timeouts, bulk-job settings, Notify template ids |
| `nomis`, `delius` | Set `nomis.enabled` / `delius.enabled` (connection warm-up) |
| `external-users` | Sets `external.enabled`, which no code reads (see [Upstream adapters](components/upstream-adapters.md)) |
| `logstash` | Logging profile set in Helm (`SPRING_PROFILES_ACTIVE: "logstash,delius,nomis,external-users"`); its definition is in `logback-spring.xml` or a shared library, not determined here |
| `dev`, `local-docker`, `test` | Local and test as above |

## Container image

`Dockerfile` uses the base image `ghcr.io/ministryofjustice/hmpps-eclipse-temurin:25-jre-jammy`. It extracts the Spring Boot layers and runs with the Application Insights Java agent (`-javaagent:agent.jar`, config `applicationinsights.json` / `applicationinsights.dev.json`).

## CI/CD

`.github/workflows/pipeline.yml` runs on every push:

1. `helm_lint` for dev, stage, preprod and prod.
2. `gradle_verify`: `./gradlew assemble check` on Java 25 with localstack SQS.
3. On `main` only: build the Docker image and push it to `ghcr.io/ministryofjustice` with SBOM and signing.
4. Deploy: `dev` and `stage` after build. Then `preprod` after `dev`, then `prod` after `preprod`. All use the shared `ministryofjustice/hmpps-github-actions` workflows.

Other workflows cover feature-branch deploys, CodeQL, OWASP, Snyk and Veracode scans (`.github/workflows/`).

## Deployment (Helm)

Chart `helm_deploy/hmpps-manage-users-api` wraps `generic-service` (product `DPS017`, service account `hmpps-manage-users`).

| Setting | Value |
|---|---|
| Replicas | 4 by default and in prod, 2 in dev |
| Hosts | `manage-users-api-dev.hmpps.service.justice.gov.uk`, `manage-users-api.hmpps.service.justice.gov.uk` (prod); stage/preprod in their values files |
| Ingress | IP allowlist (`groups: internal` plus per-environment entries) |
| Rate limiting | `rateLimitingIngress` limits `/users/search` and `/users/has-role` to 2 rps with status 429 |
| Secrets | Namespace secrets `hmpps-manage-users-api` (OAuth clients, Notify key), `hmpps-manage-users-api-application-insights`, `sqs-manage-users-bulk-user-*-secret`, `sqs-hmpps-audit-secret`, `rds-instance-output` |
| Delius role mappings | `DELIUS_ROLES_MAPPINGS_<DELIUS_CODE>: "ROLE_A,ROLE_B"` environment variables in `values.yaml` |
| Bulk throttle | `APPLICATION_BULK_JOBS_THROTTLING_API_PERMITS_PER_SECOND` (5 dev, 2.5 prod) |

## Health endpoints

- `/health/ping` always returns `{"status":"UP"}`. Other systems should use this one.
- `/health` includes the upstream ping checks and is for this service's own monitoring.
- `/info` returns the version.

## Operational scripts

`scripts/sync-user-emails/*.sh` are manual bash scripts. They obtain a token (`auth-token-functions.sh`) and call nomis-user-roles-api `PUT /users/{username}/change-email` for a generated list (`generate-email-updates.sh`, `update-emails.sh`), re-authenticating every 200 updates. They are not part of the running service.
