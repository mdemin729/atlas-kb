---
title: Development
summary: How to build, test, document and release Micronaut Security - Gradle commands, test-suite projects, CI workflows, Java 25 requirement and repository conventions.
order: 70
sources:
  - README.md
  - AGENTS.md
  - settings.gradle
  - gradle.properties
  - .github/workflows/gradle.yml
---

# Development

## Tooling

- Java 25 or later (`AGENTS.md`; `.sdkmanrc`; CI uses GraalVM CE 25).
- Gradle wrapper; build logic is in the shared plugin `io.micronaut.build.shared.settings` (`settings.gradle`) and local convention plugins in `buildSrc/` (`io.micronaut.build.internal.security-module`, `...aot-module`). Dependencies come from Gradle version catalogs - do not hard-code versions.
- Build cache and Develocity are enabled (`org.gradle.caching=true`).

## Commands

```bash
./gradlew :security:test          # narrowest module test
./gradlew :security-jwt:test
./gradlew :security-oauth2:test
./gradlew :test-suite:test
./gradlew :test-suite-jwks-cache:test
./gradlew docs                    # user guide from src/main/docs/guide
./gradlew check                   # everything
```

README suggests `./gradlew -Dgeb.env=firefox build` for the full build, which runs Geb browser tests (`test-suite-geb`).

## Test suites (not published)

| Project | Purpose |
|---|---|
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-http`, `test-suite-tomcat*` | Application-level tests in different languages and servers |
| `test-suite-jwt-tck`, `test-suite-jwt-nimbus`, `test-suite-jwks-cache` | JWT behaviour |
| `test-suite-keycloak`, `test-suite-keycloak-docker` | OAuth/OIDC against Keycloak via Testcontainers |
| `test-suite-ldap`, `test-suite-csrf-no-session`, `test-suite-security-context`, `test-suite-security-service`, `test-suite-serde`, `test-suite-hibernate-validator`, `test-suite-jackson-databind-bean-introspection-module-false` | Feature and integration cases |
| `test-suite-graal`, `test-suite-aot`, `test-suite-aot-authserver` | Native image and AOT |
| `test-suite-python` | Guide examples written in Python (CI workflow `python.yml`) |
| `test-suite-utils`, `test-suite-utils-security`, `test-suite-coverage` | Shared helpers and coverage aggregation |

Run the closest suite first; changes touching reflection, resources or service loading should run `test-suite-aot*` or `test-suite-graal`.

## CI (`.github/workflows`)

`gradle.yml` ("Java CI"): `./gradlew check jacocoReport`, optional Sonar quality gate, binary-compatibility reports, then on push `./gradlew docs` published to GitHub Pages; then reusable `graalvm-latest.yml` and `python.yml`; a final `ci-passed` gate. Other workflows: `release.yml`, `publish-snapshot.yml` (daily), `central-sync.yml`, `sonatype.yml`, `graalvm-dev.yml`, `aot.yml`, `risk-tier.yml`, `review-policy.yml`, `update-gradle-wrapper.yml`. Many are synchronized from `micronaut-project-template`; do not edit locally.

## Conventions

- Test accepted and rejected paths for any auth, token, CSRF, session or OAuth change.
- `@Internal` for non-public API, `@Experimental` for unstable API, JSpecify (`org.jspecify.annotations`) for nullability, `jakarta.inject` with constructor injection.
- Keep binary compatibility: add overloads, deprecate with replacement.
- Update `src/main/docs/guide/toc.yml` when adding guide pages.
