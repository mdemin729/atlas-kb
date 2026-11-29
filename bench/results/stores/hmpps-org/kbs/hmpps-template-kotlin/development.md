---
title: Development and deployment
summary: How to run, test, containerise and deploy hmpps-template-kotlin, including Gradle, docker-compose, GitHub Actions pipeline and Helm environments.
order: 30
sources:
  - README.md
  - Dockerfile
  - docker-compose.yml
  - .github/workflows/pipeline.yml
  - helm_deploy/values-dev.yaml
  - src/test/kotlin/uk/gov/justice/digital/hmpps/templatepackagename/integration/IntegrationTestBase.kt
---

# Development and deployment

## Tooling

- Java 25 and Kotlin (`build.gradle.kts:24-31`, `.java-version`), built with the Gradle wrapper and plugin `uk.gov.justice.hmpps.gradle-spring-boot` 11.1.2.
- Docker and docker compose for local runs.
- Renovate (`renovate.json`) manages dependency updates.

## Run locally

- Full stack: `docker compose pull && docker compose up` starts the app (port 8080) and `hmpps-auth` (host port 8090) on the `hmpps` network (`docker-compose.yml`). The app uses the `dev` profile and `HMPPS_AUTH_URL=http://hmpps-auth:8080/auth`.
- From an IDE: `docker compose up --scale hmpps-template-kotlin=0`, then run the app with the `dev` profile. `application-dev.yml` points `hmpps-auth.url` to `http://localhost:8090/auth`.
- Docker image: run `./gradlew clean assemble` and copy `build/libs/*.jar` to the repo root. Then run `docker build` with `BUILD_NUMBER`. The `Dockerfile` expects `hmpps-template-kotlin-${BUILD_NUMBER}.jar`, extracts Spring Boot layers, and starts with the Application Insights `-javaagent`. Base image is `ghcr.io/ministryofjustice/hmpps-eclipse-temurin:25-jre-jammy`.

## Tests

Run `./gradlew check`. The tests under `src/test/.../integration/` are Spring Boot tests on a random port with the `test` profile. They use `WebTestClient` and `JwtAuthorisationHelper` from `hmpps-kotlin-spring-boot-starter-test`.

`HmppsAuthApiExtension` runs a WireMock server on port 8090 as a fake HMPPS Auth. It stubs `POST /auth/oauth/token` and `GET /auth/health/ping`. The test profile (`application-test.yml`) enables springdoc, so `OpenApiDocsTest` can check the docs. `ResourceSecurityTest`, `HealthCheckTest`, `InfoTest` and `NotFoundTest` cover security, the health and info endpoints, and 404 handling. I did not read these test bodies.

## CI/CD pipeline (`.github/workflows/pipeline.yml`)

```mermaid
flowchart LR
  helm["helm_lint (dev, preprod, prod)"] --> dev
  ver["app_version"] --> verify["gradle_verify: assemble check, Java 25"]
  verify --> build["build: docker_build_ecr (main only)<br/>SBOM, signed image"]
  build --> dev["deploy_dev"]
```

- Runs on every push. Shared reusable workflows come from `ministryofjustice/hmpps-github-actions@v2`.
- The image is built and pushed to ECR only on `main`. Deploy to `dev` follows automatically.
- The `deploy_preprod` and `deploy_prod` jobs are commented out in the template. Each service must enable them.
- Other workflows run security scans: CodeQL for Actions, OWASP, Snyk and two Veracode scans (`.github/workflows/security_*.yml`). `deploy_to_env.yml` is also present. `.snyk` holds Snyk policy.

## Helm / environments

`helm_deploy/hmpps-template-kotlin/Chart.yaml` depends on charts `generic-service` 3.17 and `generic-prometheus-alerts` 2.1 from `https://ministryofjustice.github.io/hmpps-helm-charts`. `values.yaml` holds the defaults: 4 replicas, port 8080, `productId: "UNASSIGNED"`, and the Application Insights secret. Per-environment files override these:

| File | Host | Notes |
|---|---|---|
| `values-dev.yaml` | `template-kotlin-dev.hmpps.service.justice.gov.uk` | 2 replicas, swagger enabled, allowlist `digital_staff_and_mojo` and `moj_cloud_platform`, scheduled downtime on, alerts business-hours only |
| `values-preprod.yaml` | not read | |
| `values-prod.yaml` | `template-kotlin.hmpps.service.justice.gov.uk` | allowlist `global_protect` and `moj_cloud_platform` |

Dev scheduled downtime means the dev environment is switched off outside working hours. This comes from the chart's feature, whose details are not in this repo.

## After cloning the template

The README says to run the `rename-project-create-pr` workflow, which executes `rename-project.bash`. Neither is in this checkout, so I could not confirm them. It also tells you to set `productId`, create a Cloud Platform namespace, and set up Slack alert channels. The README still mentions CircleCI config in places, but the pipeline here is GitHub Actions.
