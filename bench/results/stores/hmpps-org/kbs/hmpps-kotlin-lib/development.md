---
title: Development, testing and publishing
summary: How to build and test the library with Gradle, how the test apps are used as integration harnesses, the GitHub Actions pipeline, and how versions are released to Maven Central via Sonatype.
order: 90
sources:
  - build.gradle.kts
  - settings.gradle.kts
  - gradle/wrapper/gradle-wrapper.properties
  - hmpps-kotlin-spring-boot-autoconfigure/build.gradle.kts
  - .github/workflows/pipeline.yml
  - .github/workflows/publish.yml
  - .github/workflows/security_codeql_actions_scan.yml
  - README.md
  - release-notes/3.x.md
---

# Development, testing and publishing

## Tooling

| Tool | Version | Source |
|---|---|---|
| Gradle wrapper | 9.6.1 | `gradle/wrapper/gradle-wrapper.properties` |
| JDK | 21 (toolchain and `jvmTarget`) | module `build.gradle.kts` files |
| Kotlin | 2.4.10 | `build.gradle.kts` |
| Spring Boot plugin / BOM | 4.1.1 | `hmpps-kotlin-spring-boot-autoconfigure/build.gradle.kts` |
| ktlint | 1.5.0 via `org.jlleitschuh.gradle.ktlint` 14.2.0 | same |
| Dependency updates | `com.github.ben-manes.versions`, `se.patrikerdes.use-latest-versions` | same |

## Build and test

```
./gradlew check          # compile, unit + integration tests, ktlintCheck
./gradlew publishToMavenLocal
```

- In the two autoconfigure modules, `check` is wired to depend on `ktlintCheck`. Tests run on JUnit Platform with the `com.adarshr.test-logger` plugin.
- Unit tests sit next to the code (`hmpps-kotlin-spring-boot-autoconfigure/src/test/...`), for example `ProxySupportTest`, `ResourceServerConfigurationCustomizerTest` and the SAR template controller tests.
- **Integration tests live in the test apps.** `test-app` (servlet) and `test-app-reactive` (WebFlux) are full Spring Boot services that depend on the starter through project dependencies. Their tests (`test-app/src/test/kotlin/.../integration/`) start the app and use WireMock (`HmppsAuthMockServer`, `PrisonApiMockServer`) for HMPPS Auth and prison-api. Test packages are grouped by feature: `auth/customizer`, `auth/overrides`, `clienttracking`, `health`, `resource`, `service`. The component docs in `readme-contents/` link to them as worked examples.
- The test apps build with the HMPPS Gradle plugin `uk.gov.justice.hmpps.gradle-spring-boot` 11.0.6, so they also check that the library works with how real HMPPS services are built.
- The test apps still contain `helm_deploy/`, `docker-compose.yml` and `.circleci/config.yml` copied from the HMPPS template. Nothing in this repository's workflows deploys them.

## Testing against another project locally

The README describes this procedure: bump `version` in the root `build.gradle.kts` (for example to the next minor with `-beta`), run `./gradlew publishToMavenLocal` (signing is disabled for `PublishToMavenLocal`), and point the other project at that version. Every module includes `mavenLocal()` in its repositories.

## CI pipeline (GitHub Actions)

```mermaid
flowchart LR
  push["push to any branch"] --> verify["gradle_verify<br/>(hmpps-github-actions reusable workflow)"]
  verify -->|"main only"| publish["publish.yml<br/>environment: publish"]
  publish --> sonatype["publishToSonatype +<br/>closeAndReleaseSonatypeStagingRepository"]
  sonatype --> central["Maven Central"]
  cron["weekday 05:07 UTC"] --> codeql["security_codeql_actions_scan"]
```

- `.github/workflows/pipeline.yml` runs on every push. It uses the shared `ministryofjustice/hmpps-github-actions/.github/workflows/gradle_verify.yml@v2`, and on `main` it then calls `publish.yml`. Concurrency cancels in-progress runs on branches but not on `main`.
- `.github/workflows/publish.yml` uses Temurin JDK 21 in the `publish` environment and runs `./gradlew publishToSonatype closeAndReleaseSonatypeStagingRepository`. It takes its credentials from the repository secrets `OSSRH_USERNAME`, `OSSRH_PASSWORD`, `ORG_GRADLE_PROJECT_SIGNINGKEY` and `ORG_GRADLE_PROJECT_SIGNINGPASSWORD`. Gradle reads the last two as the `signingKey`/`signingPassword` project properties for in-memory PGP signing.
- **Every push to `main` publishes the version in `build.gradle.kts`.** In the workflow files no manual approval step is visible beyond the `publish` GitHub environment, whose protection rules are not in the repository. The version must therefore be bumped before merging.
- `security_codeql_actions_scan.yml` runs a scheduled CodeQL scan of the workflows.

> The README still describes publishing as a manually approved CircleCI step and refers to CircleCI environment variables. The repository's root has no CircleCI configuration, and publishing is done by the GitHub Actions workflows above. Treat the CircleCI wording in the README as out of date.

## Sonatype / Maven Central

- The Nexus publish plugin (`io.github.gradle-nexus.publish-plugin` 1.1.0) targets `https://ossrh-staging-api.central.sonatype.com/service/local/`, with snapshots going to `https://central.sonatype.com/repository/maven-snapshots/` (`build.gradle.kts:21-30`).
- Each published module defines its own `MavenPublication` (named `autoconfigure` or `starter`) with MIT licence and SCM metadata.
- The README describes rotating the PGP key, re-uploading the repository's `public.key` to `keyserver.ubuntu.com` if Sonatype reports that the key is missing, and checking the staging repository after a failed publish.

## Versioning and release notes

- Semantic versioning. The README asks contributors to avoid breaking changes and to use `-beta`/`-wip` suffixes for experiments.
- Release notes are in `release-notes/1.x.md`, `2.x.md` and `3.x.md`. A new entry is added to the top of the current major's file. The current version is `3.1.0` (user_uuid client tracking).
