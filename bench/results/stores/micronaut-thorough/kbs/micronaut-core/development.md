---
title: Development
summary: How to build, test and release micronaut-core - Gradle commands, JDK/GraalVM requirements, test-suite layout and the GitHub Actions workflows.
order: 80
sources:
  - README.md
  - gradle.properties
  - .sdkmanrc
  - settings.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
  - CONTRIBUTING.md
---

# Development

## Build

- Tooling: Gradle wrapper (`./gradlew`), JDK `java=25.0.1-graal` per `.sdkmanrc`; CI is stated (`gradle.properties`) to run on Oracle GraalVM. The Gradle JVM gets `-Xmx4g`; build caching and parallel execution are on.
- Install locally: `./gradlew publishToMavenLocal` (`README.md`).
- Docs: `./gradlew docs` writes `build/docs/index.html`; CI runs `./gradlew docs --no-daemon` (`.github/workflows/gradle.yml:132`). Docs repository: `micronaut-projects/micronaut-docs`.
- Build logic comes from the `io.micronaut.build.*` plugins plus `buildSrc/`; version catalog `gradle/libs.versions.toml` (aliases prefixed `managed-` are BOM-managed versions).
- Kotlin/kapt tests under newer JDKs need `--add-opens` flags, configured through `kotlin.daemon.jvmargs`.

## Tests

- Unit tests live in each module; cross-cutting integration tests are the `test-suite*` modules (Java, Kotlin, Groovy, Python, logback variants, native-image variants such as `test-suite-kotlin-graalvm`, `test-suite-netty-ssl-graalvm`, `test-suite-crema-graalvm`).
- HTTP behaviour is verified by shared TCKs (`http-server-tck`, `http-client-tck`) run from `test-suite-http-*-tck-*` modules for Netty and JDK implementations.
- Tests use JUnit 5 and Spock (`usesMicronautTestJunit()` / `usesMicronautTestSpock()`); Netty tests run with leak detection `paranoid`.
- `noReflection` allow-lists enforce reflection discipline at build time.
- `benchmarks` holds JMH benchmarks.

## CI and release (`.github/workflows`)

| Workflow | Purpose (from file name; contents only partly read) |
|---|---|
| `gradle.yml` | Main build and docs |
| `graalvm-latest.yml`, `graalvm-dev.yml`, `corretto.yml` | Alternative JDK/GraalVM matrices |
| `python.yml`, `python-static-compilation.yml` | Python module tests (sharded, `python-ci-shards=2`) |
| `publish-snapshot.yml`, `sonatype.yml`, `central-sync.yml`, `release.yml` | Snapshot and release publishing |
| `sonar-pr.yml`, `qodana.yml`, `risk-tier.yml`, `review-policy.yml`, `crema.yml` | Quality, review policy and risk classification (`.github/risk-tiers.toml`) |

Release notes follow `.github/release.yml`; the release process is described in `RELEASE.adoc` and `MAINTAINING.md` (not summarized here). Contribution rules: `CONTRIBUTING.md`. Agent guidance for contributors is in `.agents/skills` and `.clinerules`.
