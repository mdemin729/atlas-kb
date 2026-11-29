---
title: Development, CI and deployment
summary: How to build, run locally with LocalStack, test, and deploy hmpps-audit-api - Spring profiles, docker-compose, Gradle tasks, GitHub Actions pipeline, Helm values per environment.
order: 90
sources:
  - readme/build_test_run.md
  - readme/maintenance.md
  - readme/inserting_data.md
  - AGENTS.md
  - build.gradle.kts
  - docker-compose.yml
  - docker-compose-test.yml
  - Dockerfile
  - .github/workflows/pipeline.yml
  - .github/workflows/deploy_to_env.yml
  - .github/workflows/deploy_feature_branch.yml
  - helm_deploy/hmpps-audit-api/values.yaml
  - helm_deploy/values-dev.yaml
  - src/main/resources/application-dev.yml
  - src/main/resources/application-localstack.yml
---

# Development, CI and deployment

## Tooling

- JDK 25, set by the Kotlin toolchain and `jvmTarget` in `build.gradle.kts:93-101`.
- Gradle via `./gradlew`, with the `uk.gov.justice.hmpps.gradle-spring-boot` plugin `11.1.2`. This plugin supplies ktlint, dependency checks and the build-info that feeds `/info` and the OpenAPI version.
- Docker, for LocalStack (SQS, S3), Postgres 18 and a local hmpps-auth.

`build.gradle.kts` forces several transitive versions to mitigate CVEs: commons-configuration2, aircompressor, commons-beanutils, httpclient5, kerby and hadoop-shaded-guava. It also excludes many Hadoop transitive modules, and `audit-suppressions.xml` holds OWASP suppressions. Revisit these when upgrading Hadoop.

## Build and test

| Task | Command |
|---|---|
| Build without tests | `./gradlew clean build -x test` |
| Start test dependencies | `TMPDIR=/private$TMPDIR docker compose up localstack` (or `docker compose -f docker-compose-test.yml up`) |
| Run tests | `./gradlew test` |
| Single test | `./gradlew test --tests "uk.gov.justice.digital.hmpps.hmppsauditapi.SomeClassTest"` |
| Dependency report / updates | `./gradlew dependencies`, `./gradlew dependencyUpdates --warning-mode all` |
| OWASP check | `./gradlew clean dependencyCheckAnalyze --info` |

Tests use H2 by default and need LocalStack running for SQS and S3. `tasks.test` forwards `-Dspring.profiles.active`, so the same tests can run against Postgres; CI provides Postgres 18. The `test` profile disables `AWSConfig`, and tests supply their own S3 configuration (`src/test/.../integration/S3TestConfig.kt`).

`AGENTS.md` asks contributors to use constructor injection, to add new Flyway migrations rather than edit existing ones, and to mirror the main package layout in tests.

## Running locally

```bash
TMPDIR=/private$TMPDIR docker compose up --scale hmpps-audit-api=0
./gradlew bootRun --args='--spring.profiles.active=dev,localstack'
```

| Profile | File | Effect |
|---|---|---|
| `dev` | `application-dev.yml` | Port 8081, H2 in-memory (`MODE=PostgreSQL`), auth at `http://localhost:9090/auth`, `saveToS3Bucket: true`, telemetry details on, Swagger on. Local only |
| `localstack` | `application-localstack.yml` | `hmpps.sqs.provider: localstack`, queues `mainQueue`, `prisonerQueue`, `persononprobationQueue`, `auditUsersQueue` with DLQs, dummy Athena/S3 names |
| `postgres` | `application-postgres.yml` | Local Postgres `audit-db` (credentials in the file are local-only defaults) |
| `aws-testing` | `application-aws-testing.yaml` | **Deployed dev only.** Enables consolidation for `STAFF,PRISONER` and registers `DevTestingController` |
| `logstash` | (from HMPPS starter) | JSON logging; set in all deployed envs |
| `test` | groups `stdout` | Used by the test suite |

`docker-compose.yml` maps hmpps-auth to host port 8090, while the `dev` profile expects 9090. You may need to align one with the other. To send a test message to LocalStack, follow `readme/inserting_data.md`, which uses `aws sqs send-message` against `mainQueue`.

## Container image

The `Dockerfile` runs on `ghcr.io/ministryofjustice/hmpps-eclipse-temurin:25-jre-jammy`. It copies the `hmpps-audit-api-${BUILD_NUMBER}.jar` built by Gradle, extracts Spring Boot layers, and adds the Application Insights agent (`applicationinsights-agent*.jar`) with both `applicationinsights*.json` configs. `APPLICATIONINSIGHTS_CONFIGURATION_FILE` selects the config per environment.

## CI/CD pipeline (`.github/workflows/pipeline.yml`)

```mermaid
flowchart LR
  push["push (any branch)"] --> verify["gradle_verify<br/>assemble check<br/>LocalStack s3,sqs + Postgres 18"]
  push --> lint["helm_lint dev/preprod/prod"]
  verify -->|"main only"| build["docker_build<br/>ghcr.io, SBOM, signed"]
  build --> dev["deploy_dev"]
  lint --> dev
  dev --> devit["dev_integration_tests<br/>STAFF, PRISONER"]
  dev --> pre["deploy_preprod"]
  pre --> preit["preprod_integration_tests"]
  pre --> prodd["deploy_prod"]
  prodd --> prodit["prod_integration_tests"]
```

- Every branch is verified. Only `main` builds the image and deploys. Concurrency cancels superseded branch runs but never `main` runs.
- The integration tests (`environment_integration_test.yml`) run on self-hosted runners against the live URL with client-credentials secrets. See [Runtime flows](flows.md#5-post-deploy-environment-integration-test).
- Whether preprod and prod deploys need manual approval depends on GitHub environment protection rules, which live outside this repository.
- `deploy_to_env.yml` redeploys an existing version on demand. `deploy_feature_branch.yml` builds a branch image and can optionally deploy it to dev.
- Security scan workflows: CodeQL, OWASP, Snyk and Veracode (`security_*.yml`).

## Environments (Helm)

The chart in `helm_deploy/hmpps-audit-api` wraps the HMPPS `generic-service` and `generic-prometheus-alerts` charts (`Chart.yaml`).

| | dev | preprod | prod |
|---|---|---|---|
| Host | `audit-api-dev.hmpps.service.justice.gov.uk` | `audit-api-preprod.hmpps.service.justice.gov.uk` | `audit-api.hmpps.service.justice.gov.uk` |
| Replicas | 2 (scheduled downtime 21:35–06:35 UTC, weekdays only up) | 2 | 4 |
| Profiles | `logstash,aws-testing` | `logstash` | `logstash` |
| hmpps-auth | `hmpps-auth.hmpps-auth-dev.svc.cluster.local` | `…-preprod…` | `…-prod…` |
| `SAVE_TO_S3_BUCKET` | false | false | false |
| Telemetry details | true | false | false |
| Swagger UI | enabled | disabled | disabled |
| DLQ retry cron | `*/10 7-20 * * 1-5` | `*/10 * * * *` | `*/10 * * * *` |

Ingress has ModSecurity enabled with OWASP CRS at paranoia level 3. Blocks are returned as 406, and the Detectify scanner gets 418. Access is limited to the `internal` allowlist group. Prometheus alerts watch the four queues, their DLQs and the RDS instance.

Secrets are loaded from Kubernetes secrets named in `values.yaml` (`namespace_secrets`). Their values are not in the repository.
