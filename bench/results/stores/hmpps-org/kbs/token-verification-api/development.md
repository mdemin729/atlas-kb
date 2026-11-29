---
title: Development and deployment
summary: How to build, run locally with Redis and HMPPS Auth via docker-compose, test with embedded Redis, and how CI builds and deploys to dev/stage/preprod/prod.
order: 50
sources:
  - build.gradle.kts
  - docker-compose.yml
  - Dockerfile
  - src/main/resources/application.yml
  - src/main/resources/application-dev.yml
  - src/test/resources/application-test.yml
  - src/test/kotlin/uk/gov/justice/digital/hmpps/tokenverification/resource/RedisExtension.kt
  - .github/workflows/pipeline.yml
  - .github/workflows/deploy_feature_branch.yml
  - helm_deploy/token-verification-api/Chart.yaml
---

# Development and deployment

## Tooling

- JDK 25 (`kotlin { jvmToolchain(25) }`), Kotlin 2.4.21, and the Gradle wrapper.
- The `uk.gov.justice.hmpps.gradle-spring-boot` plugin (11.1.2) supplies the HMPPS Spring Boot baseline: dependencies, OWASP dependency-check and so on. Extra suppressions live in `token-verification-suppressions.xml`.
- `AGENTS.md` tells agents not to run ktlint tasks.

## Build, run, test

| Command | Effect |
|---|---|
| `./gradlew build` | Compile, test and check |
| `./gradlew bootRun` | Run locally. You need a Redis, and a JWT key source such as the `dev` profile |
| `./gradlew test --tests "...TokenResourceTest"` | Run one test class |

### Spring profiles

| Profile | File | Effect |
|---|---|---|
| default | `application.yml` | Port 8080, actuator at `/`, Swagger off |
| `dev` | `application-dev.yml` | Port 8100. Validates JWTs with `classpath:local-public-key.pub`. Swagger on, health caching off |
| `local-redis` | `application-local-redis.yml` | Sets `notify-keyspace-events` to `Ex` on a standalone Redis |
| `test` | `src/test/resources/application-test.yml` | Groups in `dev`; Redis port 6380; Swagger on |
| `logstash` | from the HMPPS plugin / `logback-spring.xml` | Used in Kubernetes |

### Local stack

`docker-compose.yml` starts three containers:

- `token-verification-api`, on host port 8100.
- `token-verification-api-db`, a plain `redis` image on port 6379.
- `token-verification-oauth-server`, the `hmpps-auth` image on host port 9090, with profile `dev,token-verification`.

Through this setup HMPPS Auth calls the API and the API validates tokens against Auth's JWKS. The compose file sets `SPRING_REDIS_HOST`, the older Spring Boot property name, whereas Helm uses `SPRING_DATA_REDIS_HOST`. It is not clear from the repository whether the compose setting still takes effect.

### Tests

- Integration tests extend `IntegrationTest` and use `WebTestClient`. Most mock `TokenRepository` with `@MockitoBean` (`TokenResourceTest`).
- `RedisExtension` starts embedded Redis (`com.github.codemonstur:embedded-redis`) on port 6380 for `TokenResourceRedisTest` and `TokenRepositoryTest`.
- `JwtAuthHelper` signs test JWTs with jjwt. These match `local-public-key.pub`, which the `dev` profile uses.

## Container image

The `Dockerfile` copies `token-verification-api-${BUILD_NUMBER}.jar` into the image, extracts the Spring Boot layers, and runs on `ghcr.io/ministryofjustice/hmpps-eclipse-temurin:25-jre-jammy` with the Application Insights Java agent.

## CI/CD (`.github/workflows/`)

```mermaid
flowchart LR
  push["push to any branch"] --> verify["gradle_verify<br/>assemble check"]
  push --> lint["helm_lint<br/>dev, stage, preprod, prod"]
  verify -->|"main only"| build["docker_build<br/>ghcr.io, SBOM, signed"]
  build --> dev["deploy_dev"]
  build --> stage["deploy_stage"]
  dev --> preprod["deploy_preprod"]
  preprod --> prod["deploy_prod"]
```

- `pipeline.yml` uses the reusable workflows in `ministryofjustice/hmpps-github-actions` (`@v2`). The preprod and prod deploys are probably gated by GitHub environment approvals. Those settings live outside the repository.
- `deploy_feature_branch.yml`: a manual dispatch that builds a branch image (without the `latest` tag) and deploys it to stage.
- `deploy_to_env.yml`: manual deployment to a chosen environment.
- Security scans: `security_codeql_actions_scan.yml`, `security_owasp.yml`, `security_snyk_scan.yml`, `security_veracode_pipeline_scan.yml`, `security_veracode_policy_scan.yml`.

## Kubernetes (Helm)

`helm_deploy/token-verification-api` wraps `generic-service` 3.17 and `generic-prometheus-alerts` 2.1 from `ministryofjustice.github.io/hmpps-helm-charts`.

| Environment | Host | Replicas | JWKS source |
|---|---|---|---|
| dev | `token-verification-api-dev.prison.service.justice.gov.uk` | 2 | `hmpps-auth.hmpps-auth-dev` cluster service |
| stage | `token-verification-api-stage.prison.service.justice.gov.uk` | 1 | `sign-in-stage.hmpps.service.justice.gov.uk` |
| preprod | `token-verification-api-preprod.prison.service.justice.gov.uk` | 2 | `hmpps-auth.hmpps-auth-preprod` cluster service |
| prod | `token-verification-api.prison.service.justice.gov.uk` | chart default (not set in repo) | `hmpps-auth.hmpps-auth-prod` cluster service |

To inspect live data, the README points to the DPS Runbook (internal Confluence) for connecting to ElastiCache.
