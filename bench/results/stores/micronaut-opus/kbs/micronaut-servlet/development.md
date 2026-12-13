---
title: Development, testing and release
summary: How to build and test micronaut-servlet with Gradle and JDK 25, what the TCK and test-suite modules cover, the benchmarks project, and the GitHub Actions CI, snapshot and release pipelines.
order: 90
sources:
  - settings.gradle
  - gradle.properties
  - .sdkmanrc
  - buildSrc/src/main/groovy/io.micronaut.build.internal.servlet.module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.servlet.http-server-tck-module.gradle
  - test-suite-python/build.gradle
  - benchmarks/README.md
  - .github/workflows/gradle.yml
  - .github/workflows/graalvm-latest.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
  - .github/workflows/publish-snapshot.yml
---

# Development, testing and release

## Tooling

| Tool | Version / source |
|---|---|
| JDK | GraalVM `25.0.1-graal` (`.sdkmanrc`); modules compile with source/target 25 (`buildSrc/src/main/groovy/io.micronaut.build.internal.servlet.module.gradle`) |
| Gradle | Wrapper in the repo; settings plugin `io.micronaut.build.shared.settings` 8.1.5 (`settings.gradle`) |
| Version catalogs | `gradle/libs.versions.toml` plus imported Micronaut catalogs: core, reactor, security, serde, session, validation |
| Gradle properties | `org.gradle.caching=true`, `org.gradle.parallel=true`, `-Xmx1g`; Kotlin daemon `--add-opens` for kapt on Java 21+ (`gradle.properties`) |

## Build and test

```bash
./gradlew check                 # compile, unit and integration tests for all modules
./gradlew check jacocoReport    # what CI runs (with --continue)
./gradlew docs                  # Asciidoc guide from src/main/docs/guide
./gradlew :micronaut-http-server-jetty:test   # one module (standardized project names)
```

To test against a local `micronaut-core` checkout (e.g. while writing HTTP server TCK tests): `./gradlew -PcoreDir=/path/to/micronaut-core :test-suite-http-server-tck-jetty:test`; `settings.gradle` then calls `includeBuild(coreDir)` and substitutes `io.micronaut:*` dependencies.

### Convention plugins (`buildSrc`)

| Plugin id | Used by | Adds |
|---|---|---|
| `io.micronaut.build.internal.servlet.base` | all | base settings |
| `io.micronaut.build.internal.servlet.module` | every published module | Micronaut module conventions, Java 25, OSS Index audit exclusion for `io.undertow:undertow-core:2.4.4.Final` |
| `io.micronaut.build.internal.servlet.implementation` | `http-server-*`, some test suites | `api(micronaut-servlet-engine)`, `micronaut-graal` processor, shared test deps (validation, http-client, session, security, management) |
| `io.micronaut.build.internal.servlet.http-server-tck-module` | `test-suite-http-server-tck-*` | `micronaut-http-server-tck`, JUnit platform suite, GraalVM native build tools |

### Test modules

| Module | Purpose |
|---|---|
| `test-suite-http-server-tck-jdk`, `-jetty`, `-tomcat`, `-undertow`, `-poja-apache` | Run Micronaut's shared HTTP server TCK (`io.micronaut:micronaut-http-server-tck`) against each runtime; also run as native tests in GraalVM CI |
| `test-suite` | Java tests that double as guide snippets |
| `test-suite-groovy`, `test-suite-kotlin`, `test-suite-kotlin-jetty` | Same scenarios in Groovy and Kotlin |
| `test-suite-python` | GraalPy versions of the guide sources; tests run only with `-Ppython-ci` (`./gradlew pythonCheck -Ppython-ci`) |
| `test-suite-jetty-default-access-log`, `test-suite-jetty-logback-access-log` | Jetty access log with and without logback-access |
| `test-sample-poja` | Runnable POJA sample plus tests using `micronaut-http-poja-test` |
| Module `src/test` trees | Unit and integration tests per module, largely Spock specs (e.g. `http-server-jetty/src/test/groovy/...Spec.groovy`); the JDK module uses JUnit 6 (`http-server-jdk/build.gradle.kts`) |

## Benchmarks

`benchmarks/` is a standalone Gradle project (not in `settings.gradle`) that runs `GET /plaintext`, `GET /json` and `POST /echo` on port 8085 per runtime (`runNetty`, `runTomcat`, `runJetty`, `runUndertow`, `runJdk`) and drives them with `wrk`. Scripts `run.sh`, `run-ab.sh` (A/B of two published versions, the recommended evidence for performance changes), `run-jfr.sh`, plus `compare.py`, `jfr-top.py`, `jfr-alloc.py`. Reference results are in `benchmarks/results/` (`benchmarks/README.md`).

## CI pipelines (`.github/workflows`)

Most workflow files are synced from `micronaut-project-template` (header comment) and should not be edited here.

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR to `main`, `master`, `N.N.x` | GraalVM JDK 25, `./gradlew check jacocoReport --continue`, optional Sonar quality gate, test report, binary compatibility reports; on push builds docs and deploys `build/docs` to `gh-pages`. Then calls `graalvm-latest.yml` and `python.yml`. |
| `graalvm-latest.yml` | called from Java CI | Builds a matrix of native test tasks and runs them on GraalVM 25 |
| `graalvm-dev.yml` | not inspected in detail | GraalVM dev builds |
| `python.yml` | called from Java CI | Sharded `./gradlew pythonCheck -Ppython-ci` |
| `publish-snapshot.yml` | scheduled (daily per comment in `gradle.yml`) | `./gradlew publishToSonatype` |
| `release.yml` | GitHub release published | `./gradlew publishToMavenCentral --publishing-type=AUTOMATIC`, docs, artifact hashes |
| `central-sync.yml`, `sonatype.yml`, `sonar-pr.yml` | not inspected in detail | Maven Central sync, Sonatype, Sonar analysis for PRs (by name) |

Secrets referenced by CI (names only): `GRADLE_ENTERPRISE_ACCESS_KEY`, `DEVELOCITY_PULL_REQUEST_ACCESS_KEY`, `SONAR_TOKEN`, `GH_TOKEN`, `GH_TOKEN_PUBLIC_REPOS_READONLY`, `GH_USERNAME`, `GITHUB_TOKEN`.

Releasing (per `README.md`): publish the draft GitHub release with a tag starting with `v` (e.g. `v6.2.3`); the Release workflow publishes to Maven Central. Dependency updates come from Renovate (`.github/renovate.json`).

## Documentation

The user guide lives in `src/main/docs/guide/` (`toc.yml` orders the sections: introduction, release history, servlet API, servlet annotations, WebSocket, WAR deployment, Jetty, Tomcat, Undertow, built-in JDK HTTP server, HTTP POJA, parity with Netty, known issues, FAQ, breaking changes, repository). Configuration property tables are generated from the `@ConfigurationProperties` classes.
