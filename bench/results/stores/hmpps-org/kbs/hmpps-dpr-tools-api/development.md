---
title: Development and deployment
summary: How to build, test, configure, containerise and deploy hmpps-dpr-tools-api, including the prisons and probation Helm charts and the CI pipeline.
order: 40
sources:
  - README.md
  - build.gradle.kts
  - Dockerfile
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-dpr-tools-api/values.yaml
  - helm_deploy/hmpps-dpr-tools-api-probation/values.yaml
  - src/main/resources/application.yml
---

# Development and deployment

## Build and test

- Gradle wrapper (`./gradlew`), Kotlin 2.4.10, Java toolchain 21. The README says "Java 17 or above" and mentions Micronaut and Lombok, but the build uses Spring Boot and Kotlin, so that text is out of date.
- Plugin `uk.gov.justice.hmpps.gradle-spring-boot` supplies the Spring Boot setup.
- `./gradlew clean test` runs JUnit 5 tests. Jacoco reports are written to `build/reports/jacoco/test/html`.
- Tests live in `src/test/kotlin/.../integration/` (`ReportDefinitionIntegrationTest`, `ValidateTest`). They use H2, WireMock via `kotlin-wiremock` and the HMPPS test starter.
- The Redshift Maven repository `https://s3.amazonaws.com/redshift-maven-repository/release` is needed for the JDBC driver.

## Configuration

The main file is `src/main/resources/application.yml`.

| Variable | Purpose |
|---|---|
| `HMPPS_AUTH_URL` | Base URL of HMPPS Auth, for the token endpoint and JWKS. |
| `API_CLIENT_CREDENTIALS_ID`, `API_CLIENT_CREDENTIALS_SECRET` | Client credentials for `DPR_LIB_API`. |
| `AUTHORISED_ROLES` | Role allowed to use the API. |
| `REQUIRED_AUTH_SOURCES` | Allowed auth sources (`NOMIS` in the prisons chart). |
| `ME_CASELOADS_API_HOST` | Host for the caseloads and manage-users clients. |
| `HAS_PROBATION_DATASOURCES` | Defaults to `false`; `true` in the probation chart. |
| `REDSHIFT_JDBC_URL`, `_USER`, `_PASSWORD` | JDBC datasource for definitions. |
| `REDSHIFT_DATA_SECRETARN`, `_CLUSTER_ID`, `_DB`, `_S3_LOCATION` | Redshift Data API settings. |
| `ACTIVITIES_JDBC_*` | Optional Activities Postgres. |
| `dpr.lib.definition.repository` | `memory` (default in `application.yml`) or `redshift`. No Helm value for it was found in this repository, so which one runs in deployed environments is not determined from the repository. |

Local running against dev is described in the README. It swaps in H2 and sets `HMPPS_AUTH_URL` and `AUTHORISED_ROLES`. `docker-compose.yml` exists but was not analysed.

## Container

`Dockerfile` is a multi-stage build. A JDK 21 stage runs `./gradlew assemble`. The runtime stage is `ghcr.io/ministryofjustice/hmpps-eclipse-temurin:21-jre-jammy`, runs as user 2000, and starts the jar with the Application Insights Java agent (`applicationinsights.json`, or `applicationinsights.dev.json` in dev).

## CI/CD

`.github/workflows/pipeline.yml` calls the reusable workflow `ministryofjustice/hmpps-reporting-workflows/.github/workflows/frontend_java_pipeline.yml`.

- Pull requests into `main` run checks only.
- A merge to `main` creates a `vX.Y.Z` tag, publishes the image, and deploys the prisons and probation charts to dev and test.
- Preprod and prod are not deployed by this repo (`deploy-preprod-prod: false`). They are promoted from `hmpps-reporting-releases`.
- Slack alerts go to `dpr_cicd_alerts`.
- Other workflows: `bump-version.yml` (library version bumps, as in the recent "Bump library version" commits), `release.yml`, `schedule.yml`, `pull-request.yml`. Renovate and Dependabot are configured. `.circleci/config.yml.disabled` is unused.

## Helm

`helm_deploy/hmpps-dpr-tools-api` is the prisons chart and `helm_deploy/hmpps-dpr-tools-api-probation` is the probation chart. Per-environment overrides are in `values-{dev,test,preprod,prod}.yaml` and `values-probation-*.yaml`. Dev uses scheduled downtime on weekdays. The namespace is `hmpps-dpr-tools-<env>`. Redshift credentials are applied manually with `kubectl apply -f redshift-jdbc-secret.yaml` after base64-encoding the values. Do not commit those values.
