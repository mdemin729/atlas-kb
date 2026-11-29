---
title: Development, CI and deployment
summary: How to build, run (dev profile on H2, port 8082), and test nomis-user-roles-api; its GitHub Actions pipeline, Helm environments (dev/stage/preprod/prod), configuration and ops scripts.
order: 110
sources:
  - README.md
  - AGENTS.md
  - build.gradle.kts
  - Dockerfile
  - docker-compose.yml
  - .github/workflows/pipeline.yml
  - helm_deploy/nomis-user-roles-api/values.yaml
  - helm_deploy/values-dev.yaml
  - helm_deploy/values-prod.yaml
  - src/main/resources/application-dev.yml
  - scripts/add-roles-to-users/README.md
---

# Development, CI and deployment

## Tooling

| Item | Value | Source |
|---|---|---|
| Language / JVM | Kotlin 2.4.21, JVM toolchain 25 | `build.gradle.kts`, `.java-version` |
| Build | Gradle wrapper (`./gradlew`), plugin `uk.gov.justice.hmpps.gradle-spring-boot` 11.1.2 | `build.gradle.kts` |
| Framework | Spring Boot via `hmpps-kotlin-spring-boot-starter` 3.1.0 | `build.gradle.kts` |
| Base image | `ghcr.io/ministryofjustice/hmpps-eclipse-temurin:25-jre-jammy`, with Application Insights agent | `Dockerfile` |

## Build, run, test

- Build: `./gradlew build`. CI runs `./gradlew assemble check`.
- Tests: `./gradlew test`. Integration tests extend `src/test/kotlin/.../integration/IntegrationTestBase.kt` and use H2, WireMock (HMPPS Auth stub) and JWT helpers (`jjwt`).
- Run locally with the `dev` Spring profile (`--args='--spring.profiles.active=dev'`). It serves on **port 8082** with in-memory H2 (`MODE=Oracle`), Flyway migrations plus dev users, and expects HMPPS Auth at `http://localhost:9090/auth` (`application-dev.yml`). Health: `http://localhost:8082/health`; API docs: `/swagger-ui.html`.
- `docker-compose.yml` runs the published image with `SPRING_PROFILES_ACTIVE=dev` and maps it to host port 8081.
- Leave `spring.h2.console.enabled` set to `false` in committed config. The README explains that it triggers a false positive in the Veracode scan.

Repository conventions from `AGENTS.md`: keep DTOs in `data/`, entities in `jpa/`, controllers in `resource/`, logic in `service/`. Use constructor injection. Mirror new code with tests, using nested `Security` / `Validation` / `HappyPath` test classes. Don't run ktlint tasks. Never edit released migrations.

## Configuration

| Property / env | Purpose | Default / where set |
|---|---|---|
| `SPRING_PROFILES_ACTIVE` | `oracle` in Kubernetes; `dev` locally | Helm `values.yaml` |
| `JDBC_URL`, `DB_USERNAME`, `DB_PASSWORD` | Oracle datasource | k8s secret `nomis-user-roles-api` |
| `API_BASE_URL_OAUTH` (`api.base.url.oauth`) | HMPPS Auth base URL (JWKS + health) | per-environment values files |
| `api.health-timeout` | HMPPS Auth health ping timeout | `2s` |
| `FEATURE_RECORD-LOGON-DATE` (`feature.record-logon-date`) | Enables `record-sign-in` writes | `false` in code; `true` in all Helm envs |
| `SPRINGDOC_API-DOCS_ENABLED`, `SPRINGDOC_SWAGGER-UI_ENABLED` | OpenAPI and Swagger UI | off by default; on in dev only |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | Telemetry | k8s secret `nomis-user-roles-api-application-insights` |
| `APPLICATIONINSIGHTS_CONFIGURATION_FILE` | `applicationinsights.json` or `applicationinsights.dev.json` | Helm values |

## CI pipeline (`.github/workflows/pipeline.yml`)

```mermaid
flowchart LR
  lint["helm_lint<br/>dev, stage, preprod, prod"]
  ver["app_version"]
  verify["gradle_verify<br/>assemble check, Java 25"]
  build["build<br/>docker image to ghcr.io<br/>SBOM, signed"]
  dev["deploy_dev"]
  stage["deploy_stage"]
  preprod["deploy_preprod"]
  prod["deploy_prod"]
  ver --> verify --> build
  build --> dev
  build --> stage
  lint --> dev
  lint --> stage
  dev --> preprod --> prod
```

All jobs use shared `ministryofjustice/hmpps-github-actions` workflows. Build and deploy run on `main` only. Whether preprod and prod deployments need a manual approval depends on GitHub environment protection rules, which are not visible in the repository. Other workflows run CodeQL, OWASP dependency check, Snyk and Veracode scans (`.github/workflows/security_*.yml`).

## Environments (`helm_deploy/`)

| Env | Host | Replicas | HMPPS Auth |
|---|---|---|---|
| dev | `nomis-user-roles-api-dev.prison.service.justice.gov.uk` | 2 | `sign-in-dev.hmpps.service.justice.gov.uk/auth` |
| stage | `nomis-user-roles-api-stage.prison.service.justice.gov.uk` | 2 | `sign-in-stage.hmpps.service.justice.gov.uk/auth` |
| preprod | `nomis-user-roles-api-preprod.prison.service.justice.gov.uk` | 2 | `sign-in-preprod.hmpps.service.justice.gov.uk/auth` |
| prod | `nomis-user-roles-api.prison.service.justice.gov.uk` | 4 | `sign-in.hmpps.service.justice.gov.uk/auth` |

Chart: `generic-service` (product ID `DPS017`), with `-Xmx512m` and an ingress allowlist limited to the `internal` group, plus `generic-prometheus-alerts`. The OpenAPI config (`config/OpenApiConfiguration.kt`) lists a prod server URL of `https://nomis-user.roles-api.prison.service.justice.gov.uk`. That differs from the Helm prod host and looks like a typo.

## Operational scripts

`scripts/` holds bash + curl loops for bulk changes. Each takes `<local|dev|preprod|prod> <bearer token>` and reads `users` and `roles`/`caseloads` files:

| Script | Calls |
|---|---|
| `add-roles-to-users/add-multiple-roles-to-users-loop.bash` | `POST /users/{user}/roles/{role}?caseloadId=NWEB` |
| `delete-roles-from-users/delete-multiple-roles-from-users-loop.bash` | role deletion per user |
| `add-caseloads-to-users/add-multiple-caseloads-to-users-loop.bash` | caseload addition per user |
| `remove-all-and-add-roles-to-users/remove-all-roles-add-multiple-roles-to-users-loop.bash` | remove all, then add roles |

Responses are appended to an output file (for example `added.txt`). A 409 (already assigned) does not stop the loop.
