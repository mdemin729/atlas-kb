---
title: Development, build and CI
summary: How to build and test micronaut-servlet with Gradle, the test-suite and TCK modules, convention plugins, CI workflows and release process.
order: 80
sources:
  - settings.gradle
  - gradle.properties
  - buildSrc/src/main/groovy/io.micronaut.build.internal.servlet.http-server-tck-module.gradle
  - .github/workflows/gradle.yml
  - README.md
  - MAINTAINING.md
---

# Development, build and CI

## Build

- Gradle multi-project, root name `servlet-parent`, version `6.2.3`, group `io.micronaut.servlet` (`gradle.properties`). Uses settings plugin `io.micronaut.build.shared.settings` 8.1.5 and imports the Micronaut version catalogs (core, reactor, security, serde, session, validation) in `settings.gradle`. Project names are standardized with the `micronaut-` prefix (`useStandardizedProjectNames`), e.g. `micronaut-servlet-core`.
- Convention plugins in `buildSrc/`: `...servlet.base`, `...servlet.module` (library), `...servlet.implementation` (runtime modules; adds `servlet-engine` and a test classpath with http-client, session, security, management, validation), `...servlet.http-server-tck-module` (TCK runner with GraalVM native test support).
- CI uses Java 25 (GraalVM) (`.github/workflows/gradle.yml`); the Gradle build uses toolchains (`.sdkmanrc` exists).
- Build against a local micronaut-core checkout: `./gradlew -PcoreDir=/path/to/micronaut-core :test-suite-http-server-tck-jetty:test` (composite build, `settings.gradle`).

Common commands: `./gradlew check`, `./gradlew :http-server-jetty:test`, `./gradlew docs` (builds the Asciidoc guide from `src/main/docs/guide`).

## Test projects

| Module | Purpose |
|---|---|
| `test-suite-http-server-tck-{jdk,tomcat,undertow,jetty,poja-apache}` | Run `micronaut-http-server-tck` against each runtime; no production code |
| `test-suite`, `test-suite-groovy`, `test-suite-kotlin`, `test-suite-kotlin-jetty` | Language/feature tests |
| `test-suite-python` | Python-based tests, run by `python.yml` |
| `test-suite-jetty-default-access-log`, `test-suite-jetty-logback-access-log` | Jetty access log variants |
| `test-sample-poja` | POJA sample application |
| `benchmarks/` | Separate Gradle build with `run.sh`, `run-ab.sh`, `run-jfr.sh`, `compare.py` and stored results (6.1.0, 6.2, Spring) |

## CI and release

- `gradle.yml` ("Java CI"): on push/PR to `master`, `main`, `N.N.x`: `./gradlew check jacocoReport`, optional Sonar (`sonar-pr.yml` for PRs), JUnit report, binary-compatibility report artifacts, docs build and publish to GitHub Pages on push; then reusable `graalvm-latest.yml` (native tests) and `python.yml`. The file is synced from `micronaut-project-template` and should not be edited here.
- Other workflows: `graalvm-dev.yml`, `publish-snapshot.yml` (daily snapshots), `release.yml`, `central-sync.yml`, `sonatype.yml`.
- Release: publish the draft GitHub release with a tag starting with `v` (e.g. `v6.2.3`); the Release workflow publishes to Maven Central (`README.md`). `.github/scripts/vulnerability-audit*.{sh,py}` support dependency audits.
- Binary compatibility is checked per module; disabled for `http-server-jdk` and `servlet-websocket`.
- Secrets referenced by CI (names only): `GRADLE_ENTERPRISE_ACCESS_KEY`, `DEVELOCITY_PULL_REQUEST_ACCESS_KEY`, `SONAR_TOKEN`, `GH_TOKEN`, `GH_USERNAME`, `GH_TOKEN_PUBLIC_REPOS_READONLY`.
