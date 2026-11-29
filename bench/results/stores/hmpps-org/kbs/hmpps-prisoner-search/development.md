---
title: Development, build and deployment
summary: How to build, run locally with localstack, test, and deploy both apps - Gradle layout, GitHub Actions pipelines, Helm environments, cronjobs and configuration.
order: 80
sources:
  - README.md
  - build.gradle.kts
  - .github/workflows/pipeline-search.yml
  - hmpps-prisoner-search-indexer/helm_deploy/hmpps-prisoner-search-indexer/values.yaml
  - hmpps-prisoner-search-indexer/helm_deploy/values-dev.yaml
  - hmpps-prisoner-search/helm_deploy/values-dev.yaml
---

# Development, build and deployment

## Tooling

Java 25 (`jvmToolchain(25)`), Kotlin, Gradle wrapper, ktlint, Docker (localstack for OpenSearch/SQS/SNS), PostgreSQL for the indexer. Gradle plugin `uk.gov.justice.hmpps.gradle-spring-boot` provides common HMPPS build conventions.

## Build specifics

- The indexer's `compileKotlin` depends on `build<Name>ApiModel` tasks which download each dependency's `/v3/api-docs` (dev environment URLs) via `write<Name>Json` and generate Kotlin clients with `org.openapi.generator`. Builds therefore need network access to those dev services. Specs: alerts, complexity-of-need, csra, incentives, nomis-prisoner, prison-register, restricted-patients (prison-api generation is commented out).
- Each app defines a `testSmoke` JVM test suite run after dev deployment.

## Running locally

Per `README.md`: prefer pointing at dev (T3) services; only AWS pieces use localstack. Commands:

```shell
docker compose up --scale hmpps-prisoner-search=0 --scale hmpps-prisoner-search-indexer=0
SPRING_PROFILES_ACTIVE=dev ./gradlew bootRun
docker compose -f docker-compose-test.yml up   # tests
./gradlew test
```

The `dev` profile (`application-dev.yml`) points at localhost ports (auth 8090, prison-api 8093, restricted-patients 8095, incentives 8096, alerts 8097, complexity-of-need 8098, prison-register 8099) and localstack queues `index-queue`, `hmpps-domain-queue`, `offender-queue`, `publish-queue`. Note the README run command uses the root `bootRun`; with two apps you would normally select a subproject (`:hmpps-prisoner-search:bootRun`) - not verified.

Raw OpenSearch access is possible only inside the Cloud Platform namespaces via the `opensearch-proxy-cloud-platform` pod port-forward (README).

## CI/CD

Workflows in `.github/workflows/`: `pipeline-search.yml` and `pipeline-indexer.yml` (path-filtered on their subproject, `common/**` and `build.gradle.kts`): helm lint for dev/preprod/prod, `gradle_verify` with localstack (`opensearch,sqs,sns`) and `./localstack/setup-opensearch.sh`, `:common:check`, Docker build to `ghcr.io/ministryofjustice/<app>` (main only, SBOM + signed), deploy dev → smoke test → preprod → prod using `ministryofjustice/hmpps-github-actions` reusable workflows. Other workflows: OWASP, Snyk, Veracode, CodeQL actions scan, API docs check, PR checks, `deploy_to_env.yml`.

## Deployment configuration

Helm charts under `*/helm_deploy/` (`generic-service`, product id `DPS072`). Environment overrides in `values-dev|preprod|prod.yaml`. Dev has scheduled downtime on weekdays. Indexer-specific: 4 replicas, `batchjobs` cronjobs, `cron.snapshot_schedule` for OpenSearch snapshots (restore suspended except preprod), Prometheus alerts on SQS queues and RDS/OpenSearch, ModSecurity ingress rules. Search app allow-lists specific IP ranges and the `internal` group.

## Configuration notes

| Setting | Meaning |
|---|---|
| `csra.from-csra-api` / `CSRA_FROM_CSRA_API` | Take CSRA from the CSRA service instead of Prison API |
| `index-build.page-size` | NOMIS ID range size for refresh (1000) |
| `INDEX_BUILD_COMPLETE_THRESHOLD` | Set in dev (500000); usage not examined |
| `diff.events`, `diff.host`, `diff.prefix` | Whether/how domain events are formed; prefix used to avoid clashing with other environments |
| `publish.delayInSeconds`, `republish.delayInSeconds` | Delay for outbound events / ASSESSMENT republish (5s) |
| `batch.enabled`, `batch.type` | Run as a one-shot batch job |
| `hmpps.sqs.*` | Queue and topic definitions; `HMPPS_SQS_USE_WEB_TOKEN` for IRSA |
