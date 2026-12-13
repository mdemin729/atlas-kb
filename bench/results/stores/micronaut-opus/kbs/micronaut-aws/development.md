---
title: Development
summary: Building and testing micronaut-aws - Gradle and convention plugins, Java 25/GraalVM toolchain, the test-suite projects (TCK, native, per-HTTP-client, LocalStack), CI workflows, snapshot and release publishing.
order: 120
sources:
  - settings.gradle.kts
  - gradle.properties
  - gradle/libs.versions.toml
  - .sdkmanrc
  - buildSrc/build.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.aws-base.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.aws-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.aws-tests.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.aws-native-tests.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.aws.http-server-tck-module.gradle
  - aws-bom/build.gradle.kts
  - .github/workflows/gradle.yml
  - .github/workflows/release.yml
  - .github/workflows/graalvm-latest.yml
---

# Development

## Tooling

| Item | Value | Evidence |
|---|---|---|
| Build tool | Gradle (wrapper), Kotlin DSL for most modules | `settings.gradle.kts` |
| Shared build logic | `io.micronaut.build.shared.settings` 8.0.1 plus local convention plugins in `buildSrc` | `settings.gradle.kts`, `buildSrc/src/main/groovy/` |
| Java | Source/target 25 | `io.micronaut.build.internal.aws-base.gradle` |
| Local JDK suggestion | `java=25.0.1-graal` (SDKMAN) | `.sdkmanrc` |
| Micronaut | 5.1.12 (core BOM), test 5.1.1 | `gradle/libs.versions.toml` |
| AWS SDK | v2 `2.54.3`, v1 `1.12.797` | same |
| Lambda libraries | `aws-lambda-java-core` 1.4.0, `-events` 3.16.1, `-serialization` 1.4.1 | same |
| Alexa SDK | 2.86.0 | same |
| Kotlin | 2.3.21 (for Kotlin test suites; kapt needs the `--add-opens` flags in `gradle.properties`) | `gradle.properties` |

Version catalogs of sibling Micronaut projects are imported in `settings.gradle.kts` (`importMicronautCatalog(...)` for discovery-client, groovy, mongodb, reactor, serde, servlet, security, views, validation), giving the `mn*` accessors used in build files (e.g. `mnSerde.micronaut.serde.jackson`).

## Convention plugins (buildSrc)

| Plugin id | Applied by | Effect |
|---|---|---|
| `io.micronaut.build.internal.aws-base` | everything | Maven Central repo, Java 25 |
| `io.micronaut.build.internal.aws-module` | every published module | `aws-base` + Micronaut `module` plugin (publishing, docs, binary-compat checks); OSS Index audit excluding compile-only deps and two accepted CVEs from the Alexa SDK (`CVE-2025-52999`, `CVE-2024-47554`) |
| `io.micronaut.build.internal.aws-tests` | test suites | JUnit Platform |
| `io.micronaut.build.internal.aws-native-tests` | `test-suite-graal*` | GraalVM Native Build Tools with metadata repository, `-H:+SharedArenaSupport` |
| `io.micronaut.build.internal.aws.http-server-tck-module` | `test-suite-http-server-tck-*` | Micronaut HTTP server TCK on JUnit 5 |

`buildSrc` also hosts `UserAgentProviderGeneratorTask`, wired into `aws-ua/build.gradle` to generate `GeneratedUserAgentProvider` into `build/generated/user-agent` (not cached for `SNAPSHOT` versions; excluded from Spotless).

## Building and testing

```bash
./gradlew build                   # compile, unit tests, checks for all modules
./gradlew check jacocoReport      # what CI runs
./gradlew :micronaut-function-aws-api-proxy:test   # one module (standardized project names)
./gradlew docs                    # user guide from src/main/docs/guide
```

Project paths use the standardized names (`micronaut-` prefix), matching the `projects.micronautAwsCommon`-style accessors in build files. Exact task names beyond those used in CI were not verified.

Tests are mostly Spock (`src/test/groovy`) with some JUnit 5. Several modules and suites use **Testcontainers**: LocalStack (`testcontainers-localstack`) for SDK, Secrets Manager, Parameter Store and Lambda client tests; MongoDB in `function-aws` tests; `io.floci:testcontainers-floci` is also declared in the catalog. Docker must be available for those tests. CI sets `TESTCONTAINERS_RYUK_DISABLED=true`.

### Test-suite projects (not published)

| Project(s) | Purpose |
|---|---|
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin` | Code samples for the user guide (`io.micronaut.docs.*` packages) and integration tests, per language |
| `test-suite-aws-sdk-v2`, `test-suite-s3` | SDK v2 and S3 integration |
| `test-suite-groovy-aws-sdk-v2-http-client-{apache4,apache5,crt,netty,urlconnection}` | One project per SDK HTTP client so each runs with only its implementation on the classpath |
| `test-suite-aws-lambda-events`, `-serde`, `-jacksondatabind` | Lambda event (de)serialization with different JSON stacks |
| `test-suite-function-client-aws`, `-groovy`, `-kotlin` | `@FunctionClient` |
| `test-suite-http-server-tck-function-aws-api-gateway-proxy-{payloadv1,payloadv2,alb}`, `test-suite-http-server-tck-function-aws-api-proxy-test` | Micronaut HTTP server TCK against each Lambda HTTP adapter |
| `test-suite-graal`, `test-suite-graal-logging` | GraalVM native-image tests |
| `test-suite-utils` | Shared Testcontainers helpers (LocalStack, MongoDB) |

## CI (GitHub Actions)

The workflows are synchronised from `micronaut-project-template` (header comment in each file).

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` ("Java CI") | push / PR to `master` and `x.y.x` branches | GraalVM CE Java 25; `./gradlew check jacocoReport --continue`; Sonar if token present; JUnit report; uploads binary-compatibility reports; on push publishes snapshots (`publishToSonatype docs`) and deploys docs to `gh-pages` |
| `graalvm-latest.yml`, `graalvm-dev.yml` | `graalvm-latest`: push / PR to `master` and `x.y.x`; `graalvm-dev` triggers not inspected | Matrix of native builds via `micronaut-projects/github-actions/graalvm/*` |
| `release.yml` | GitHub release published | Temurin 25; vulnerability audit (`.github/scripts/vulnerability-audit.sh`, advisory for M/RC); pre-release action; publish to Sonatype; further steps (docs, version bump) per the template |
| `publish-snapshot.yml`, `central-sync.yml`, `sonatype.yml` | various | Snapshot and Maven Central synchronisation |

Secrets referenced by CI are named in the workflow files (Develocity, Sonatype, Sonar, GitHub tokens); their values are not in the repository.

## Release process

Per `README.md`: publish the drafted GitHub release with a tag starting with `v` (e.g. `v5.1.1`), then monitor the Release workflow. The release commit updates `projectVersion` in `gradle.properties` (latest commit: "[skip ci] Release v5.1.1").

## Bill of materials

`aws-bom` uses the Micronaut `bom` plugin to publish `io.micronaut.aws:micronaut-aws-bom`. Suppressions document removed artifacts: `aws-serverless-core` (removed in 4.0.0) and `aws-cdk-lib` / `micronaut-aws-cdk` (moved to Micronaut Starter in 4.0.0).

## Documentation

User guide sources are Asciidoc under `src/main/docs/guide/` with the table of contents in `toc.yml`; the published guide lives at `https://micronaut-projects.github.io/micronaut-aws/latest/guide`.
