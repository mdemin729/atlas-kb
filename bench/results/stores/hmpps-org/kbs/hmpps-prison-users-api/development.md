---
title: Development and deployment
summary: How to build, run locally (docker compose, dev profile), test, and how the GitHub Actions pipeline and Helm deploy hmpps-prison-users-api to dev, stage, preprod and prod.
order: 60
sources:
  - README.md
  - build.gradle.kts
  - docker-compose.yml
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-prison-users-api/values.yaml
---

# Development and deployment

## Tooling

Kotlin 2.4 on JDK 25 (`jvmToolchain(25)`), Gradle wrapper, Spring Boot via `uk.gov.justice.hmpps.gradle-spring-boot` plugin 11.1.2. Build/check: `./gradlew assemble check`.

## Running locally

- `docker compose pull && docker compose up` starts the app image, HMPPS Auth (host port 8090) and LocalStack (SNS/SQS, 4566, eu-west-2).
- For IDE runs: `docker compose up --scale hmpps-prison-users-api=0`, run the app with profile `dev` and `HMPPS_AUTH_URL=http://localhost:8090/auth`. The `dev` profile uses in-memory H2 (PostgreSQL mode) and LocalStack. For real Postgres, start `docker-compose-test.yml` and use profiles `dev,local-postgres`.
- Calling write endpoints needs a token with the relevant role, e.g. `ROLE_MANAGE_NOMIS_USER_ACCOUNT` for unlock.
- README sections "Tests" and "Running locally" are TODO; the above comes from the later README section.

## Tests

Integration tests under `src/test/kotlin` extend `IntegrationTestBase`/`SqsIntegrationTestBase`, use Testcontainers LocalStack and WireMock (`HmppsAuthMockServer`). `ResourceSecurityTest` and `OpenApiDocsTest` check role annotations and the API docs.

## Configuration

| Setting | Where | Meaning |
|---|---|---|
| `HMPPS_AUTH_URL` | helm env / `hmpps-auth.url` | JWKS base |
| `SPRING_DATASOURCE_*` | secret `rds-instance-output` | Postgres connection (`sslmode=verify-full`) |
| `HMPPS_SQS_TOPICS_DOMAINEVENTS_ARN` | secret `hmpps-domain-events-topic` | SNS topic |
| `sync.lock.retry-backoff-ms`, `sync.lock.max-wait-ms` | `application.yml` | Lock tuning |
| `user-cleanup.batch-size` | `application.yml` | Cleanup batch |
| `SPRINGDOC_API-DOCS_ENABLED`, `SPRINGDOC_SWAGGER-UI_ENABLED` | `values-dev.yaml` | Docs only on in dev |

## CI/CD

`.github/workflows/pipeline.yml`: helm lint (dev, stage, preprod, prod) and `gradle_verify` (Java 25) on every push; on `main`, build and push the image to `ghcr.io/ministryofjustice/hmpps-prison-users-api` (SBOM, signed), then deploy dev and stage, then preprod (after dev), then prod (after preprod). Reusable workflows come from `ministryofjustice/hmpps-github-actions@v2`. Separate workflows run CodeQL, OWASP, Snyk and Veracode scans.

Helm: chart `helm_deploy/hmpps-prison-users-api`, 4 replicas by default (2 in dev), product id `DPS017`, internal allowlist, ingress host for dev `prison-users-api-dev.prison.service.justice.gov.uk`. Per-env overrides are in `helm_deploy/values-*.yaml`.
