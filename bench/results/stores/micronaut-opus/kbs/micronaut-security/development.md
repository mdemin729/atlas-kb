---
title: Development
summary: How to build and test micronaut-security with Gradle and Java 25, which test suite covers what (AOT, GraalVM, Keycloak, LDAP, Python, Geb), and how CI and releases to Maven Central work.
order: 100
sources:
  - README.md
  - AGENTS.md
  - settings.gradle
  - gradle.properties
  - .sdkmanrc
  - buildSrc/src/main/groovy/io.micronaut.build.internal.security-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.security-base.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
  - test-suite-python/build.gradle
  - test-suite-keycloak-docker/src/main/java/io/micronaut/security/oauth2/keycloak/docker/Keycloak.java
---

# Development

## Tooling

| Tool | Version / source |
|---|---|
| JDK | Java 25 (`.sdkmanrc`: `java=25.0.1-graal`; CI uses GraalVM 25) |
| Gradle | Wrapper (`gradlew`); settings plugin `io.micronaut.build.shared.settings` 8.2.3 |
| Micronaut | Core `5.2.26`, platform `5.2.8` (`gradle/libs.versions.toml`) |
| Docker | Needed for Testcontainers-based suites (Keycloak, MySQL, Selenium) |

Dependency versions come from `gradle/libs.versions.toml` plus Micronaut catalogs imported in `settings.gradle` (`mn`, `mnSerde`, `mnReactor`, `mnSession`, `mnData`, `mnSql`, `mnCache`, `mnViews`, `mnValidation`, `mnServlet`, `mnMultitenancy`, `mnHibernateValidator`). Module build files must not hard-code versions (`AGENTS.md`).

## Build and test commands

```bash
./gradlew build                     # everything; README suggests -Dgeb.env=firefox for browser tests
./gradlew :security:test            # core module
./gradlew :security-jwt:test
./gradlew :security-oauth2:test
./gradlew :test-suite:test
./gradlew :test-suite-jwks-cache:test
./gradlew check jacocoReport        # what CI runs
./gradlew docs                      # AsciiDoc guide from src/main/docs/guide
```

Prefer the narrowest task that proves a change (`AGENTS.md`). Changes affecting reflection, resources, service loading or generated metadata should also run `test-suite-aot*` or `test-suite-graal`.

## Convention plugins

| Plugin (`buildSrc/src/main/groovy/`) | Applies |
|---|---|
| `io.micronaut.build.internal.security-module` | Micronaut module plugin, `io.micronaut.errorprone.no-reflection` (only the NoReflection check), JaCoCo enabled locally, JUnit Platform with Micronaut Test, Logback |
| `io.micronaut.build.internal.security-base` | Maven Central repository, verbose test logging, `testcontainers` system property |
| `io.micronaut.build.internal.security-tests` | Used by test-suite projects |
| `io.micronaut.build.internal.aot-module` | Used by `security-aot` |

Binary compatibility checks run against previous releases (configured per module with `micronautBuild.binaryCompatibility`). Keep deprecated constructors and add overloads instead of changing public signatures.

## Test suites

| Project | Covers |
|---|---|
| `test-suite` | Cross-module Groovy/Spock integration tests |
| `test-suite-groovy`, `test-suite-kotlin` | Doc examples in Groovy and Kotlin |
| `test-suite-python` | Doc examples written in Python on GraalPy (`io.micronaut.build.internal.python`); runs only in the Python CI workflow (`python-ci` property) |
| `test-suite-http`, `test-suite-security-context`, `test-suite-security-service` | HTTP behaviour, security context propagation, `SecurityService` (with MySQL via Testcontainers) |
| `test-suite-jwt-tck`, `test-suite-jwt-nimbus`, `test-suite-jwks-cache` | JWT conformance, Nimbus specifics, JWKS caching |
| `test-suite-keycloak`, `test-suite-keycloak-docker` | OpenID Connect against Keycloak (`quay.io/keycloak/keycloak:26.0.7`) |
| `test-suite-ldap` | LDAP authentication |
| `test-suite-csrf-no-session` | CSRF without the session module |
| `test-suite-geb` | Browser tests with Geb/Selenium (WebDriver container via Testcontainers) |
| `test-suite-tomcat`, `test-suite-tomcat-groovy` | Servlet runtime |
| `test-suite-graal` | GraalVM native image |
| `test-suite-aot`, `test-suite-aot-authserver` | Micronaut AOT optimizations |
| `test-suite-serde`, `test-suite-jackson-databind-bean-introspection-module-false`, `test-suite-hibernate-validator` | Serialization and validation variants |
| `test-suite-coverage` | Aggregated JaCoCo coverage verification |
| `test-suite-utils`, `test-suite-utils-security` | Shared test helpers |

Security-sensitive changes (authentication, authorization, token parsing, CSRF, session, OAuth/OIDC, JWT/JWKS, cookies, `WWW-Authenticate`) need tests for both accepted and rejected paths (`AGENTS.md`).

## CI

Most workflows are synchronised from the Micronaut project template and should not be edited locally (header comment in `.github/workflows/gradle.yml`).

- **Java CI** (`gradle.yml`) – on pushes and PRs to `main`, `master` and `N.N.x`: `./gradlew check jacocoReport`, Sonar analysis (quality gate), test report, binary-compatibility report upload; on pushes, builds docs and publishes them to GitHub Pages. Then calls `graalvm-latest.yml` (native tests) and `python.yml` (Python tests); `ci-passed` aggregates results.
- **Other workflows** – `graalvm-dev.yml`, `aot.yml`, `publish-snapshot.yml` (daily snapshots), `sonar-pr.yml`, `risk-tier.yml` / `review-policy.yml` (PR risk classification via `.github/risk-tiers.toml`), `update-gradle-wrapper.yml`, `issue-type.yml`.
- **Release** (`release.yml`) – on a published GitHub release: vulnerability audit (`.github/scripts/vulnerability-audit.sh`), pre-release, `./gradlew docs`, `./gradlew publishToMavenCentral --publishing-type=AUTOMATIC`, provenance generation, docs to GitHub Pages, post-release version bump. `central-sync.yml` and `sonatype.yml` handle Maven Central synchronisation.

Secrets used by CI (names only): `GH_TOKEN`, `SONAR_TOKEN`, `GRADLE_ENTERPRISE_ACCESS_KEY`, `DEVELOCITY_PULL_REQUEST_ACCESS_KEY`, `GH_TOKEN_PUBLIC_REPOS_READONLY`, `GH_USERNAME`, plus signing/publishing secrets in `release.yml`.

## Documentation

The user guide lives in `src/main/docs/guide` (AsciiDoc, ordered by `toc.yml`). Doc snippets are pulled from tests through the `tests*` properties in `gradle.properties`.
