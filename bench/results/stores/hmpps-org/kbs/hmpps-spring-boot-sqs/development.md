---
title: Development, testing and publishing
summary: How to build and test the library (unit tests, test-app integration tests against LocalStack/Testcontainers), run the example apps locally, the GitHub Actions pipeline, and publishing to Maven Central.
order: 90
sources:
  - build.gradle.kts
  - hmpps-sqs-spring-boot-autoconfigure/build.gradle.kts
  - hmpps-sqs-spring-boot-starter/build.gradle.kts
  - test-app/build.gradle.kts
  - test-app-reactive/build.gradle.kts
  - docker-compose-test.yml
  - create-test-messages.sh
  - .github/workflows/pipeline.yml
  - .github/workflows/publish.yml
  - .github/copilot-instructions.md
  - readme-docs/RunningLocally.md
  - readme-docs/PUBLISHING.md
  - readme-docs/CONTRIBUTING.md
---

# Development, testing and publishing

## Tooling

| Tool | Version / source |
|---|---|
| Gradle | wrapper (`gradle/wrapper/gradle-wrapper.properties`) |
| Kotlin | 2.4.10 in the library modules, 2.4.20 (`kotlin("plugin.spring")`) in the test apps |
| JVM | library targets Java 21 (`jvmToolchain(21)`); the test apps use toolchain 25 |
| Spring Boot | 4.1.1 (plugin in autoconfigure; BOM in starter) |
| AWS SDK v2 | BOM 2.54.4 |
| Spring Cloud AWS | 4.1.0 (`spring-cloud-aws-starter-sqs`/`-sns`, autoconfigure excluded) |
| Lint | `org.jlleitschuh.gradle.ktlint` 14.2.0 with ktlint 1.5.0; `check` depends on `ktlintCheck` |
| Docker | for LocalStack (`localstack/localstack:4`, `SERVICES=sns,sqs`) |

The test apps use the HMPPS Gradle plugin `uk.gov.justice.hmpps.gradle-spring-boot` 11.0.11 and `hmpps-kotlin-spring-boot-starter` 3.0.3 for security and auth test helpers.

## Running tests

| Command | What runs |
|---|---|
| `./gradlew hmpps-sqs-spring-boot-autoconfigure:test` | Unit tests with mocked AWS clients (`hmpps-sqs-spring-boot-autoconfigure/src/test`). |
| `./gradlew test-app:test` | Servlet integration tests. |
| `./gradlew test` | Everything, including `test-app-reactive`. |

The integration tests need LocalStack on port 4566. `IntegrationTestBase` starts a Testcontainers LocalStack only if nothing is already listening there (`LocalStackContainer.instance` in `test-app/src/test/kotlin/.../integration/testcontainers/LocalStackContainer.kt`). For faster loops, start it once with:

```
docker compose -f docker-compose-test.yml up localstack
```

(`readme-docs/RunningLocally.md` writes the file name as `docker compose-test.yml`, which is a typo for `docker-compose-test.yml`.)

Integration test coverage, by test class in `test-app/src/test/kotlin/uk/gov/justice/digital/hmpps/templatepackagename/integration/`: admin endpoints (`HmppsQueueResourceTest`, `HmppsQueueAdminTest`), security (`ResourceSecurityTest`), event processing over topics and queues, error visibility (`HmppsErrorVisibilityHandlerTest`), audit (`HmppsAuditTest`), spy-bean overrides (`HmppsQueueSpyBeanTest`), tracing with and without propagation, and queue/topic health (`health/` package). `test-app-reactive` has a similar but smaller set.

## Running the example apps

1. Start LocalStack (above).
2. Run `test-app` or `test-app-reactive` from the IDE with Spring profile `localstack`. `application-localstack.yml` defines fixed queue and topic names such as `inbound-queue` and `inbound-topic`.
3. Send sample messages with `create-test-messages.sh [all|sqs|sqs-emit|sqs-header-emit|sns|sns-emit]`, which uses the AWS CLI against `http://localhost:4566`.

To see spans in Application Insights, attach the agent jar produced by `./gradlew test-app:assemble` and set `APPLICATIONINSIGHTS_CONFIGURATION_FILE` and `APPLICATIONINSIGHTS_CONNECTION_STRING`.

The Helm charts, Dockerfile-related settings and `.github/workflows` inside `test-app/` and `test-app-reactive/` are copies from `hmpps-template-kotlin`, kept for easy diffing. They are not wired into this repository's CI.

## CI pipeline

`.github/workflows/pipeline.yml` runs on every push to any branch:

```mermaid
flowchart LR
  push["git push (any branch)"] --> verify["gradle_verify<br/>(ministryofjustice/hmpps-github-actions@v2)"]
  verify -->|"main only"| publish["publish.yml<br/>environment: publish (manual approval)"]
  publish --> central["Maven Central<br/>(Sonatype OSSRH staging)"]
```

- Concurrency: in-progress runs are cancelled on branches but not on `main`.
- `publish.yml` sets up Temurin Java 21 and runs `./gradlew publishToSonatype closeAndReleaseSonatypeStagingRepository`. The GitHub Environment `publish` has required reviewers and holds the secrets `OSSRH_USERNAME`, `OSSRH_PASSWORD`, `ORG_GRADLE_PROJECT_SIGNINGKEY` and `ORG_GRADLE_PROJECT_SIGNINGPASSWORD` (names only).
- `security_codeql_actions_scan.yml` runs CodeQL on the workflow definitions.

## Publishing

- The version is set once in the root `build.gradle.kts` (`allprojects { version = "7.6.0" }`). Bump it per semver before merging.
- The root build only configures `io.github.gradle-nexus.publish-plugin` against `https://ossrh-staging-api.central.sonatype.com/service/local/`. Each library module defines its own `MavenPublication` (`autoconfigure`, `starter`) and signs it with in-memory PGP keys.
- Local testing against another project: bump to a `-beta` version, then run `./gradlew publishToMavenLocal`. Signing is disabled for `PublishToMavenLocal`.

## Contribution conventions

From `readme-docs/CONTRIBUTING.md` and `.github/copilot-instructions.md`:

- Raise PRs for review in Slack `#kotlin-dev`.
- New features should already be proven in at least 3 HMPPS services and have run in production for at least 3 months.
- Every PR that changes published behaviour updates `release-notes/<major>.x.md` and, where the public API changes, `README.md`.
- `test-app` is synced with `hmpps-template-kotlin` only on explicit request.
