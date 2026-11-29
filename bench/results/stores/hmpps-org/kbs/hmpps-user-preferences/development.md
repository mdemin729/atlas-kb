---
title: Development and deployment
summary: How to build, run, test and deploy hmpps-user-preferences, including profiles, CI pipeline, Helm environments and data model.
order: 30
sources:
  - README.md
  - build.gradle.kts
  - .github/workflows/pipeline.yml
  - helm_deploy/hmpps-user-preferences/values.yaml
  - src/main/resources/db/migration/V1_0__create_preferences_table.sql
---
# Development and deployment

## Data model

One table, created by `src/main/resources/db/migration/V1_0__create_preferences_table.sql`:

```mermaid
erDiagram
  preference {
    int8 id PK
    varchar hmpps_user_id
    varchar name
    varchar value
  }
```

A "preference" with N items is N rows sharing `hmpps_user_id` and `name`. No unique constraints or indexes are defined in the migration. Flyway locations: `classpath:db/migration` and `classpath:db/local`.

## Tooling

Java 25 (Kotlin 2.4, `jvmToolchain(25)`), Gradle wrapper, Docker. ktlint enforced (`./gradlew ktlintFormat`).

## Run locally

- In-memory DB, dev auth: `SPRING_PROFILES_ACTIVE=h2,dev ./gradlew bootRun`
- Postgres: `docker-compose up postgres`, then `SPRING_PROFILES_ACTIVE=postgres,dev ./gradlew bootRun`
- Empty DB: `./scripts/db-init.sh`
- Local Docker image: `./scripts/docker-build-local.sh`

Datasource URL defaults (`application.yml`): `localhost:5432`, db `postgres`, user `root`, schema `hmppsuserpreferences`; overridden by `DATABASE_*` env vars.

## Tests

`./gradlew assemble check`. Pact tests (`*PactTest*`) are excluded from `test` and run by the `pactTestPublish` task, which reads `PACT_PROVIDER_TAG`, `PACT_PROVIDER_VERSION`, `PACT_PUBLISH_RESULTS`. Integration tests mock HMPPS Auth with WireMock (`HmppsAuthMockServer.kt`).

## CI/CD

`.github/workflows/pipeline.yml`: helm lint (dev/preprod/prod) and `gradle_verify` run on every push; `develop` builds a Docker image to `ghcr.io/ministryofjustice/hmpps-user-preferences` and deploys to dev; `main` deploys to preprod, then prod (manual approval per README). `deploy_to_qa.yaml` is a manual QA deploy. Security scan workflows: CodeQL, OWASP, Snyk, Veracode.

## Helm

Chart values in `helm_deploy/hmpps-user-preferences/values.yaml` (4 replicas default, port 8080, ingress allowlist `internal`) and per-env `helm_deploy/values-{dev,qa,preprod,prod}.yaml` (prod: 2 replicas, host `hmpps-user-preferences.hmpps.service.justice.gov.uk`).
