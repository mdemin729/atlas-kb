---
title: Development
summary: How to build, test and release micronaut-discovery-client - Gradle modules and convention plugins, Testcontainers-based tests, GraalVM native and Python doc tests, and the GitHub Actions pipeline.
order: 70
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - discovery-client/build.gradle
  - discovery-client-tests/build.gradle
  - buildSrc/src/main/groovy
  - .github/workflows/gradle.yml
  - .github/workflows/graalvm-latest.yml
  - .github/workflows/release.yml
  - README.md
---

# Development

## Tooling

- **Gradle** wrapper (version in `gradle/wrapper/gradle-wrapper.properties`; recent commits bump it to 9.8.1), with the Micronaut shared settings plugin `io.micronaut.build.shared.settings` 8.1.4 (`settings.gradle`).
- **JDK 25.** CI builds with GraalVM CE 25 (`.github/workflows/gradle.yml`).
- **Docker**, for the Testcontainers tests (Consul image `consul:1.9.0`, Vault through `org.testcontainers:testcontainers-vault`).
- Project coordinates come from `gradle.properties`: `projectGroup=io.micronaut.discovery`, `projectVersion=5.2.0`. Because `useStandardizedProjectNames = true`, the Gradle project `discovery-client` is published as `micronaut-discovery-client`.

## Modules

| Gradle project | Plugin | Purpose |
|---|---|---|
| `discovery-client` | `io.micronaut.build.internal.discovery-client-module` | The published library. Its tests are Spock/Groovy with Jackson Databind |
| `discovery-client-bom` | `io.micronaut.build.internal.bom` | Published BOM |
| `discovery-client-tests` | `discovery-client-tests` | Spock tests with `micronaut-jackson-databind` excluded and Micronaut Serde used instead |
| `test-suite-consul-graal`, `-graal-serde`, `-graal-jacksondatabind`, `test-suite-consul-watch` | `discovery-client-tests` / `-tests-consul` | Consul integration tests (JUnit 5), and native-image tests in CI |
| `test-suite-consul-utils` | | Shared Testcontainers `Consul` helper |
| `test-suite-spring-cloud-config-server` | `discovery-client-tests` | JUnit tests for `ConfigServerResponse` / `ConfigServerPropertySource` |
| `test-suite-docs-java`, `-kotlin`, `-groovy`, `-python` | `discovery-client-docs` | Code samples for the guide. Python samples run only with `-Ppython-ci` |

Version catalogs: `gradle/libs.versions.toml` (Micronaut 5.2.15, platform 5.2.2, Serde 3.2.4, Reactor 4.3.0, Validation 5.2.1, Test 5.1.0), plus the imported Micronaut, Serde, Reactor and Validation catalogs (`settings.gradle`).

## Common commands

```bash
./gradlew check                 # compile, checkstyle, spotless, all JVM tests
./gradlew :micronaut-discovery-client:test
./gradlew jacocoReport          # coverage (CI runs check jacocoReport)
./gradlew docs                  # build the Asciidoc guide from src/main/docs/guide
```

The project path `:micronaut-discovery-client` follows from the standardized project names. The exact task names come from the Micronaut build plugins and are not listed in this repository.

## Code conventions

- Java sources carry the Apache 2.0 header (`gradle/license.gradle`). Checkstyle config is in `config/checkstyle/checkstyle.xml`.
- Spotless excludes `AmazonInfo.java`, `DataCenterInfo.java` and `LeaseInfo.java` (`discovery-client/build.gradle`).
- Annotation processors: `micronaut-graal`, `micronaut-validation-processor` and `micronaut-serde-processor`. Response models have to stay serde-introspectable.
- Native image metadata lives in `discovery-client/src/main/resources/META-INF/native-image/io.micronaut.discovery/client/`.
- Binary-compatibility reports are produced in CI (`**/build/reports/binary-compatibility-*.html`). Public API changes are checked against the previous release.

## CI pipeline (GitHub Actions)

```mermaid
flowchart LR
    push["push / PR to main, master, N.N.x"]
    build["gradle.yml build<br/>check jacocoReport"]
    sonar["Sonar quality gate"]
    native["graalvm-latest.yml<br/>native test matrix"]
    python["python.yml"]
    snap["publishToSonatype docs<br/>(push only)"]
    pages["GitHub Pages docs<br/>(push only)"]
    release["release.yml<br/>on published release"]

    push --> build
    build --> sonar
    sonar --> native
    sonar --> python
    build --> snap
    snap --> pages
    release -->|"Sonatype, docs, provenance"| pages
```

- The `.github/workflows/*.yml` files are synced from `micronaut-project-template`. Do not edit them here.
- A snapshot is published to Sonatype on every push to a release branch. The workflow then publishes docs to `gh-pages`.
- To release, publish the draft GitHub release with a `v`-prefixed tag. `release.yml` then runs a vulnerability audit, publishes to Sonatype/Maven Central, uploads build provenance hashes and publishes the docs (`README.md`, `.github/workflows/release.yml`).
- `TESTCONTAINERS_RYUK_DISABLED=true` is set in CI.

Secrets used by CI (names only): `SONAR_TOKEN`, `GRADLE_ENTERPRISE_ACCESS_KEY`, `DEVELOCITY_PULL_REQUEST_ACCESS_KEY`, `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GH_TOKEN`, `GH_TOKEN_PUBLIC_REPOS_READONLY`, `GH_USERNAME`.

## Running against real servers

The test suites start containers by themselves. To try the library by hand, run a local Consul agent on port 8500 (or Eureka on 8761, Vault on 8200, Spring Cloud Config on 8888). Then set `consul.client.*` or `eureka.client.*` in a sample application, or a `micronaut.config.import` URI. The guide page `src/main/docs/guide/serviceDiscoveryConsulStartingConsul.adoc` describes how to start Consul.
