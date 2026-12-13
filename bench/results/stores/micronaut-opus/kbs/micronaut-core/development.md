---
title: Development, build and CI
summary: How to build and test micronaut-core — GraalVM JDK 25 toolchain, Gradle convention plugins, the no-reflection and binary-compatibility checks, test suites and TCKs, docs, and the GitHub Actions pipelines that build, test and publish to Maven Central.
order: 100
sources:
  - CONTRIBUTING.md
  - README.md
  - .sdkmanrc
  - gradle.properties
  - settings.gradle
  - buildSrc/src/main/groovy
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
  - .github/workflows/publish-snapshot.yml
---

# Development, build and CI

## Toolchain

| Need | Value | Evidence |
|---|---|---|
| JDK | GraalVM for JDK 25. `CONTRIBUTING.md` names 25.1.3 (`sdk install java 25.1.3-graalce`); `.sdkmanrc` pins `java=25.0.1-graal` | `CONTRIBUTING.md:9-16`, `.sdkmanrc` |
| Build | Gradle wrapper, settings plugin `io.micronaut.build.shared.settings` 8.2.5, typesafe project accessors | `settings.gradle` |
| Docker | Required by parts of the test suite (Testcontainers) | `CONTRIBUTING.md:22-24` |
| Windows | Docker Desktop and OpenSSL on `PATH` | `CONTRIBUTING.md:113-118` |

`gradle.properties` turns on build caching and parallel builds, and sets `-Xmx4g`. It also disables the JVMCI compiler for build JVMs (`-XX:-UseJVMCICompiler`), because CI runs on Oracle GraalVM, where Graal is the default top-tier JIT.

## Common commands

| Task | Command |
|---|---|
| Full verification (tests and quality checks) | `./gradlew check` |
| Install into the local Maven repository | `./gradlew publishToMavenLocal` |
| Checkstyle for a module | `./gradlew <module-name>:checkstyleMain` |
| Raw guide only | `./gradlew publishGuide` (or `pG`), output in `build/working/02-docs-raw/index.html` |
| Full docs with API and configuration reference | `./gradlew docs`, output in `build/docs/index.html` |
| Geb browser tests | `./gradlew -Dgeb.env=chrome check` |
| Python suites | `./gradlew pythonCheck -Ppython-ci -Ppython-ci-shard=1/2` (as CI runs it) |
| Processor sanity check | `./gradlew -q :micronaut-core-processor:compileJava` (from `core-processor/AGENTS.md`) |

Project paths use the standardized names, for example `:micronaut-inject-java` for directory `inject-java` (`settings.gradle`, `useStandardizedProjectNames = true`).

## Convention plugins (`buildSrc`)

| Plugin | Purpose |
|---|---|
| `io.micronaut.build.internal.convention-library` | Standard published library |
| `io.micronaut.build.internal.convention-core-library` | Core libraries; adds the `micronautBuild.core { ... }` extension (`MicronautCoreExtension`) for flags such as `usesMicronautTestJunit()` and `documented` |
| `io.micronaut.build.internal.convention-no-reflection` | Applies Error Prone No Reflection; each module allow-lists classes with `noReflection { allowIn(class, categories...) }` |
| `io.micronaut.build.internal.convention-nullaway` | NullAway (JSpecify `@NullMarked` packages) |
| `io.micronaut.build.internal.convention-quality` | Root-level aggregated test report (`testAggregateTestReport`, which `check` depends on) and the HTML sanity check of the docs |
| `io.micronaut.build.internal.convention-python` | Applies `io.micronaut.build.internal.python` (from the shared build plugins). `pythonCheck` sharding is configured in the root `build.gradle` (lines 131-178) |

Checkstyle (`config/checkstyle/checkstyle.xml`), Spotless, Sonar and Jacoco come from the shared Micronaut build plugins, not from `buildSrc`.
| `io.micronaut.build.internal.convention-test-library`, `functional-test`, `convention-geb-base` | Test-only projects |

### Checks that commonly fail a PR

- **NoReflection.** Any new reflective call, class load or `ServiceLoader` use fails compilation unless the class is allow-listed or the call is suppressed with `@SuppressWarnings("NoReflection")` (`CONTRIBUTING.md:95-111`).
- **Binary compatibility (japicmp).** Removing or changing public API fails the build. Reports are written to `**/build/reports/binary-compatibility-*.html`. Removed packages can be allowed through `RemovedPackages` (`core/build.gradle.kts:52-59`).
- **Checkstyle and Javadoc.** Public classes need Javadoc.
- **Netty leak detection.** It runs in `paranoid` mode in the `http-server-netty` tests.

## Test layout

| Kind | Projects |
|---|---|
| Module unit tests | `<module>/src/test` (Spock/Groovy and JUnit 5) |
| Compile-and-run processor tests | `inject-java-test`, `inject-groovy-test`, `inject-kotlin-test`, `inject-python-test`, `inject-test-utils` |
| Language suites | `test-suite` (Java and Groovy docs examples), `test-suite-kotlin`, `test-suite-kotlin-ksp-all-open`, `test-suite-groovy`, `test-suite-python`, `test-suite-python-corpus`, `test-suite-jdt` (Eclipse compiler) |
| HTTP TCKs | `http-tck`, `http-server-tck`, `http-client-tck`, run by `test-suite-http-server-tck-{netty,jdk}`, `test-suite-http2-server-tck-netty`, `test-suite-http-client-tck-{netty,jdk}` |
| GraalVM native | `test-suite-logback-graalvm`, `test-suite-netty-ssl-graalvm`, `test-suite-kotlin-graalvm`, `test-suite-crema-graalvm` |
| Logging and config | `test-suite-logback*`, `test-suite-property-source` |
| Benchmarks | `benchmarks` (JMH) |

Code snippets in the guide are pulled from test sources, through the paths defined in `gradle.properties` (`testsjava`, `testsuite`, `testsuitekotlin`, ...).

## CI pipelines (`.github/workflows`)

```mermaid
flowchart LR
  push["push / pull_request"]
  build["gradle.yml: build<br/>./gradlew check jacocoReport<br/>(GraalVM JDK 25)"]
  sonar["Sonar quality gate"]
  docs["./gradlew docs<br/>publish to micronaut-docs gh-pages"]
  native["graalvm-latest.yml<br/>native tests"]
  python["python.yml<br/>pythonCheck, 2 shards"]
  gate["Java CI passed"]

  push --> build --> sonar
  build -->|"push only"| docs
  sonar -->|"not failed"| native
  sonar -->|"not failed"| python
  build --> gate
  native --> gate
  python --> gate
```

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` (Java CI) | push and PR to `main`, `master`, `X.Y.x`; PRs to `python/**`, `stack/**` | `./gradlew check jacocoReport`, Sonar, test report, binary-compat artifacts. On pushes it also builds the docs and publishes them to `micronaut-projects/micronaut-docs` `gh-pages`. Then it calls the native and Python workflows. The single required check is `Java CI passed` |
| `python.yml` | called from `gradle.yml` | Detects Python projects, then runs `pythonCheck` in `python-ci-shards` shards |
| `graalvm-latest.yml`, `graalvm-dev.yml`, `corretto.yml`, `crema.yml`, `python-static-compilation.yml` | various | Builds on alternative JDKs and native image variants |
| `publish-snapshot.yml` | daily | `./gradlew publishToSonatype` (snapshots) |
| `release.yml` | GitHub release | Vulnerability audit, docs, `./gradlew publishToMavenCentral --publishing-type=AUTOMATIC`, provenance, GitHub Pages, post-release version bump |
| `central-sync.yml` | manual | `publishToSonatype closeAndReleaseSonatypeStagingRepository` |
| `risk-tier.yml`, `review-policy.yml`, `sonar-pr.yml`, `qodana.yml`, `sonatype.yml`, `issue-type.yml` | PR and housekeeping | Risk tiering (`.github/risk-tiers.toml`), review rules, static analysis, dependency scanning |

`gradle.yml` is synchronised from the `micronaut-project-template` repository (header comment), so edits belong there.

Release notes and process: `RELEASE.adoc`, `MAINTAINING.md`. Dependency updates come from Renovate (`.github/renovate.json`).
