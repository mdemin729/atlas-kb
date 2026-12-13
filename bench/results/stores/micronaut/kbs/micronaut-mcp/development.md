---
title: Development
summary: How to build, test, document and release micronaut-mcp: Gradle setup, test suites, CI workflows and versions.
order: 70
sources:
  - settings.gradle
  - gradle/libs.versions.toml
  - .github/workflows/gradle.yml
  - README.md
  - buildSrc/src/main/groovy/io.micronaut.build.internal.mcp-module.gradle
---

# Development

## Build

- Gradle multi-project (`settings.gradle`, `rootProject.name = 'micronaut-mcp-parent'`) using the Micronaut shared settings plugin `io.micronaut.build.shared.settings` and convention plugins in `buildSrc` (`io.micronaut.build.internal.mcp-module`, `mcp-base`, `mcp-native-tests`, `mcp-test-java`).
- Versions in `gradle/libs.versions.toml`: Micronaut 5.2.26, Micronaut Serde 3.2.6, JSON Schema 2.4.0, Security 5.5.2, MCP Java SDK 2.2.0.
- CI builds with GraalVM CE, Java 25 (`.github/workflows/gradle.yml`). Local JDK pin is in `.sdkmanrc`.
- Tests use JUnit 6 (`TestFramework.JUNIT6`) in the module build files.
- Commands: `./gradlew check` (CI runs `./gradlew check jacocoReport`), `./gradlew docs` builds the AsciiDoc guide into `build/docs`.

## Test suites

| Project | Purpose (from name; contents not individually inspected) |
|---|---|
| `test-suite-moon` | Shared sample MCP server used by client tests |
| `test-suite-security` | Micronaut Security integration |
| `test-suite-jackson-databind` | Jackson databind variant |
| `test-suite-graal` | GraalVM native image tests |
| `test-suite-client-java-sdk` | Java SDK client tests |
| `test-suite-mcp-http-tck*` | HTTP conformance (async/sync/common) |
| `test-suite-docs-{java,kotlin,groovy,python}` | Documentation samples per language |

## CI and release

- `gradle.yml` (Java CI): build and `check`, optional Sonar, then reusable `graalvm-latest.yml` (native) and `python.yml`; on push, builds docs and publishes to GitHub Pages (`gh-pages`).
- Snapshots: `publish-snapshot.yml` daily. Release: publish the draft GitHub release with a `v`-prefixed tag; the Release workflow runs, then "Maven Central Sync" is triggered manually (`README.md`).
- Workflow files are synced from `micronaut-project-template`; edit them there.
- Quality: Checkstyle (`config/checkstyle`), binary-compat checks with japicmp (`config/accepted-api-changes.json`), `.github/scripts/risk-tier.py` and vulnerability audit scripts.
