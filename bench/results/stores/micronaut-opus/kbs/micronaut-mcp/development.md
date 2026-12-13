---
title: Development, testing and release
summary: How to build and test the Gradle multi-project (Java 25, GraalVM), what each test-suite project covers, the CI workflows, binary-compatibility checks and the release/snapshot pipeline.
order: 70
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.build.internal.mcp-module.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
  - .github/workflows/publish-snapshot.yml
  - .github/workflows/central-sync.yml
  - test-suite-docs-python/build.gradle
---

# Development, testing and release

## Tooling

| Item | Value | Evidence |
|---|---|---|
| Build | Gradle wrapper, multi-project `micronaut-mcp-parent` | `settings.gradle`, `gradle/wrapper/gradle-wrapper.properties` |
| Settings plugin | `io.micronaut.build.shared.settings` `8.1.5`; imports Micronaut version catalogs (`mn`, `mnSerde`, `mnSecurity`, `mnJsonSchema`, `mnValidation`, `mnLangchain4j`, `mnMicrometer`) | `settings.gradle` |
| JDK in CI | GraalVM, Java `25` | `.github/workflows/gradle.yml` |
| Key versions | Micronaut core `5.2.26`, MCP Java SDK `2.2.0`, Serde `3.2.6`, JSON Schema `2.4.0`, LangChain4j integration `2.4.0`, Micrometer `6.1.2` | `gradle/libs.versions.toml` |
| Project version | `2.2.0`, group `io.micronaut.mcp` | `gradle.properties` |
| Test framework | JUnit 6 (`TestFramework.JUNIT6`) in published modules | module `build.gradle.kts` files |

Convention plugins live in `buildSrc/src/main/groovy`: `io.micronaut.build.internal.mcp-base`, `mcp-module` (applies the Micronaut internal module plugin and `binaryCompatibility.enabledAfter("1.0.0")`), `mcp-native-tests`, `mcp-test-java`.

## Common commands

| Goal | Command |
|---|---|
| Build and run all JVM tests | `./gradlew check` |
| Coverage | `./gradlew check jacocoReport` |
| User guide | `./gradlew docs` (sources in `src/main/docs/guide`, structure in `toc.yml`) |
| Python docs examples | `./gradlew pythonCheck -Ppython-ci` (Python tests only run with `-Ppython-ci`) |
| Publish snapshot | `./gradlew publishToSonatype` (CI only) |

Binary compatibility is checked with japicmp against the previous release; reports are written to `**/build/reports/binary-compatibility-*.html`. `micronaut-mcp-java-sdk-json` is checked only after `2.2.0`, and the server module feeds that jar into its own check because the classes used to live in the server jar.

## Test-suite projects

None of these are published.

| Project | Purpose |
|---|---|
| `test-suite-mcp-http-tck` | Technology compatibility kit: JUnit tests (`InitializeTest`, `PingTest`, `ToolsTest`, `ToolsCallTest`, `PromptsListTest`, `PromptsGetTest`, `ResourcesListTest`, `ResourcesGetTest`) that send raw HTTP to a server obtained via `McpHttpServerSupplier` (ServiceLoader) |
| `test-suite-mcp-http-tck-common` | Shared primitives (`Tools`, `Prompts`, `Resources`) and the supplier registration for the TCK |
| `test-suite-mcp-http-tck-sync` / `-async` | Run the TCK against the sync and reactive HTTP servers |
| `test-suite-moon` | Small sample app (`MoonPhasesService`, `MoonTools`) used as a server by client module tests |
| `test-suite-client-java-sdk` | Integration tests of the Java SDK client |
| `test-suite-security` | Server together with Micronaut Security (exact scenarios not reviewed for this page) |
| `test-suite-jackson-databind` | Server running with Jackson Databind instead of Serde |
| `test-suite-graal` | GraalVM native-image tests |
| `test-suite-docs-java`, `-kotlin`, `-groovy`, `-python` | Code snippets included in the user guide, compiled and tested per language |

## CI workflows (`.github/workflows`)

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` ("Java CI") | push / PR on `main`, `master`, `N.N.x` | `check jacocoReport`, Sonar quality gate, test report, binary-compat artifacts; on push builds docs and publishes to GitHub Pages; then calls `graalvm-latest.yml` (native tests) and `python.yml` (sharded `pythonCheck`); a final "Java CI passed" job is the required check |
| `graalvm-dev.yml`, `graalvm-latest.yml` | called / scheduled | Native test matrix |
| `publish-snapshot.yml` | daily | `publishToSonatype` snapshots |
| `release.yml` | GitHub release published | `docs`, `publishToMavenCentral --publishing-type=AUTOMATIC` |
| `central-sync.yml` | manual | `publishToSonatype closeAndReleaseSonatypeStagingRepository` |
| `sonar-pr.yml`, `review-policy.yml`, `risk-tier.yml`, `sonatype.yml`, `update-gradle-wrapper.yml` | various | Analysis, review policy, maintenance |

Many workflows are synced from `micronaut-project-template` (header comment in `gradle.yml`); edit them there.

## Release process

From `README.md`: publish the draft GitHub release with a `v`-prefixed tag (e.g. `v2.2.0`), watch the Release workflow, and, if needed, run "Maven Central Sync". The latest commit on this branch is the automated `[skip ci] Release v2.2.0`.

## Repository guidance for agents

The repository contains assistant guidance in `.agents/skills/`, `.clinerules/` and `.github/instructions/` (coding, docs, Gradle and guide-writing conventions). They describe contributor conventions; they are not part of the runtime.
