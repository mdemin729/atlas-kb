---
title: Development
summary: Building and testing micronaut-test with Gradle - toolchain, convention plugins, per-module test setup, integration test suites, CI workflows, snapshot/release publishing and docs.
order: 80
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - .sdkmanrc
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.micronaut-test-module.gradle
  - test-junit5/build.gradle
  - test-kotest5/build.gradle
  - test-suite-sql-r2dbc/build.gradle.kts
  - test-suite-at-sql-jpa/build.gradle.kts
  - test-suite-python/build.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/release.yml
  - .github/workflows/python.yml
---

# Development

## Toolchain

| Item | Value | Evidence |
|---|---|---|
| JDK | GraalVM `25.0.1-graal` (SDKMAN), CI matrix Java `25` | `.sdkmanrc`, `.github/workflows/gradle.yml` |
| Build | Gradle wrapper, settings plugin `io.micronaut.build.shared.settings` 8.1.2 | `settings.gradle`, `gradle/wrapper/gradle-wrapper.properties` |
| Micronaut | core 5.2.5, platform 5.1.5, data 5.1.5, sql 7.2.0, r2dbc 7.1.0, serde 3.2.2, reactor 4.3.0 | `gradle/libs.versions.toml` |
| Managed test libs | JUnit 6.1.3, Spock 2.4-groovy-5.0, Kotest 6.2.5, Mockito 5.23.0, MockK 1.14.11, REST-assured 6.0.1, ByteBuddy 1.18.12, Testcontainers 2.0.5 | `gradle/libs.versions.toml` |

Gradle caching and parallel builds are on (`gradle.properties`); Develocity predictive test selection is off because Kotest is not supported by it.

## Build structure

- Root project `test-parent` applies `io.micronaut.build.internal.parent` (`build.gradle`).
- Version catalogs: the local `libs` catalog plus imported Micronaut catalogs `mn`, `mnData`, `mnSerde`, `mnSpring`, `mnSql`, `mnR2dbc`, `mnReactor`, `mnHibernateValidator` (`settings.gradle`). Typesafe project accessors (`projects.micronautTestCore`) are enabled.
- Published modules apply the convention plugin `io.micronaut.build.internal.micronaut-test-module` (`buildSrc/...`), which wraps `io.micronaut.build.internal.module` and substitutes `io.micronaut.test:*` dependencies with local projects.
- `test-core` uses `java-test-fixtures`; its fixtures are consumed by other modules' tests as `testRuntimeOnly(testFixtures(projects.micronautTestCore))`, but fixture variants are not published.
- `test-bom` uses `io.micronaut.build.internal.bom` with suppressions for removed artifacts (e.g. `micronaut-test-kotest`) and Kotest artifacts missing from Maven Central.

## Common commands

| Goal | Command |
|---|---|
| Full check (as CI) | `./gradlew check jacocoReport --continue` |
| One module's tests | `./gradlew :micronaut-test-junit5:test` |
| JUnit suite under parallel execution | `./gradlew :micronaut-test-junit5:test -PparallelMode=concurrent -PparallelClassesMode=concurrent` |
| Python test suite | `./gradlew pythonCheck -Ppython-ci` |
| Docs | `./gradlew docs` (Asciidoc guide in `src/main/docs/guide`, TOC `toc.yml`) |
| Publish snapshot | `./gradlew publishToSonatype` (CI only, needs Sonatype credentials) |

## Module test setups worth knowing

| Module | Notes | Evidence |
|---|---|---|
| `test-junit5` | Java + Kotlin (KSP) tests; GraalVM `nativeTest` configured; tags `parallel-fixture`/`lifecycle-fixture` excluded; uses H2, Tomcat JDBC, Hibernate JPA | `test-junit5/build.gradle` |
| `test-spock` | Groovy tests with `micronaut-inject-groovy`, Hikari + H2, Spring, Hibernate Validator, Reactor | `test-spock/build.gradle` |
| `test-kotest5` | KAPT; runs only the `kotest` engine | `test-kotest5/build.gradle` |
| `test-rest-assured` | Uses the JUnit 6 test framework setting | `test-rest-assured/build.gradle` |
| `test-netty-leak` | `LeakyTest`/`LeakySpec` excluded from normal runs; executed explicitly by `LeakPresenceExtensionTest` | `test-netty-leak/build.gradle.kts` |
| `test-type-pollution` | `-XX:+EnableDynamicAgentLoading`; JaCoCo disabled for tests | `test-type-pollution/build.gradle.kts` |
| `test-suite-sql-r2dbc` | `@Sql` against MySQL via Testcontainers + R2DBC; native test capable | `test-suite-sql-r2dbc/build.gradle.kts` |
| `test-suite-at-sql-jpa` | `@Sql` with Hibernate JPA + PostgreSQL via Testcontainers | `test-suite-at-sql-jpa/build.gradle.kts` |
| `test-suite-python` | Python tests compiled by the Micronaut Python compiler (`io.micronaut.build.internal.python`); annotation processors must be `testImplementation`; `micronaut.python.pool.enabled=false` | `test-suite-python/build.gradle` |

Testcontainers suites need a Docker daemon; CI sets `TESTCONTAINERS_RYUK_DISABLED=true`.

## CI and release

Workflows in `.github/workflows/` are synced from the Micronaut project template (header comment in `gradle.yml`).

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR to `main`, `master`, `X.Y.x` | GraalVM 25 build, `check jacocoReport`, Sonar quality gate, test report, binary-compatibility reports; on push publishes snapshots to Sonatype and docs to GitHub Pages; then calls `graalvm-latest.yml` for native tests |
| `graalvm-latest.yml`, `graalvm-dev.yml` | called / scheduled | Native-image test matrix (details not read) |
| `python.yml` (Python CI) | push / PR to `main`, `master`, `X.Y.x` | Runs the GraalPy suites with `pythonCheck -Ppython-ci`; the regular Java CI skips Python tests because the plugin only runs them when `python-ci` is set |
| `release.yml` | GitHub release published | Vulnerability audit, `publishToMavenCentral`, provenance subject generation, docs publishing, post-release version bump |
| `publish-snapshot.yml`, `central-sync.yml`, `sonatype.yml`, `sonar-pr.yml`, `update-gradle-wrapper.yml` | various | Snapshot publishing, Maven Central sync, Sonar on PRs, wrapper updates |

Secrets referenced by CI (names only): `SONAR_TOKEN`, `GRADLE_ENTERPRISE_ACCESS_KEY`, `DEVELOCITY_PULL_REQUEST_ACCESS_KEY`, `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GH_TOKEN`, `GH_TOKEN_PUBLIC_REPOS_READONLY`, `GH_USERNAME`.

Release process per `README.md`: update the draft GitHub release, then monitor the Release workflow. Dependency updates are automated by Renovate (`.github/renovate.json`).

## Code conventions

Checkstyle (`config/checkstyle/`), license headers (`config/HEADER`, `gradle/license.gradle`), Spotless (`config/spotless.license.java`). Public modules run binary-compatibility checks via the Micronaut build plugins (explicitly configured in `test-netty-leak` and `test-type-pollution`).
