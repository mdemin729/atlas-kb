---
title: Development, build and release
summary: How to build and test micronaut-tracing with Gradle (JDK 25, convention plugins, version catalog), the multi-language doc test suites, binary-compatibility checks, and the GitHub Actions CI/release pipeline.
order: 80
sources:
  - settings.gradle
  - gradle.properties
  - .sdkmanrc
  - buildSrc/src/main/groovy/io.micronaut.build.internal.tracing-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.tracing-base.gradle
  - tracing-bom/build.gradle
  - test-suite-python/build.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
---

# Development, build and release

## Tooling

| Tool | Version / source |
|---|---|
| JDK | `java=25.0.1-graal` in `.sdkmanrc`. CI uses GraalVM JDK 25 (`.github/workflows/gradle.yml`) |
| Gradle | Wrapper (`gradlew`). Settings plugin `io.micronaut.build.shared.settings` 8.1.3 (`settings.gradle`) |
| Micronaut | Core BOM `5.2.9`, platform `5.1.5` (`gradle/libs.versions.toml`) |
| Docker | Needed for Kafka tests (Testcontainers) |

The build uses the shared Micronaut build plugins. `settings.gradle` imports the Micronaut version catalogs (`mn`, `mnGrpc`, `mnReactor`, `mnRxjava3`, `mnSerde`, `mnKafka`, `mnData`, `mnR2dbc`, `mnSql`) through `importMicronautCatalog`. Project-specific versions are kept in `gradle/libs.versions.toml`.

## Convention plugins (`buildSrc`)

| Plugin | Applies to | Does |
|---|---|---|
| `io.micronaut.build.internal.tracing-base` | everything | `mavenCentral()`, verbose test logging |
| `io.micronaut.build.internal.tracing-module` | every published module | `io.micronaut.build.internal.module` plus `micronaut-inject-java` and `micronaut-docs-asciidoc-config-props` annotation processors, Spock/Groovy + Netty server for tests, OSS Index audit exclusions |
| `io.micronaut.build.internal.tracing-tests` | test suites | Only applies `tracing-base` |
| `io.micronaut.build.internal.tracing-native-tests` | native test projects | GraalVM native test setup (contents not examined) |

`tracing-bom` applies `io.micronaut.build.internal.bom` and lists every project except `kotlin-tests`. Its `suppressions` block controls which group IDs the imported OpenTelemetry, Brave and Zipkin BOMs may manage (`tracing-bom/build.gradle`).

## Common commands

```bash
./gradlew check                      # compile, unit tests, checkstyle, binary-compat
./gradlew :micronaut-tracing-opentelemetry-http:test
./gradlew check jacocoReport         # what CI runs
./gradlew docs                       # build the Asciidoc guide (src/main/docs/guide)
./gradlew pythonCheck -Ppython-ci    # Python doc snippets (GraalPy), skipped otherwise
```

Project paths use the standardised names, for example `:micronaut-tracing-opentelemetry-http`, because of `useStandardizedProjectNames = true`.

## Tests

- **Module tests** live in `tracing-*/src/test`, mostly Spock (Groovy) with some JUnit. OpenTelemetry modules test against `opentelemetry-sdk-testing` (in-memory exporters).
- **Documentation test suites**: `test-suite-java`, `test-suite-kotlin`, `test-suite-groovy` and `test-suite-python` contain the same guide examples (`HelloService`, `AwsResourceProvider`, `OpenTelemetryBuilderCustomizerExample`, `InMemorySpanExporterFactory`) in each language. The guide includes these snippets. The Python suite is compiled by `micronaut-inject-python` and runs only with `-Ppython-ci` (`test-suite-python/build.gradle`).
- `test-suite-java/src/test/java/opentelemetry/` contains an end-to-end HTTP tracing test (`HttpTracingTest`) and native-image metadata.
- `tests/kotlin-tests` covers Kotlin coroutine propagation.

## Binary compatibility

The Micronaut build plugin checks binary compatibility against the previous release. Some modules adjust this:

| Module | Setting |
|---|---|
| `tracing-opentelemetry-jdbc` | `enabledAfter '6.8.1'` |
| `tracing-opentelemetry-ucp` | `enabledAfter '8.0.0'` |
| `tracing-opentelemetry-r2dbc` | `enabled = false` |
| `tracing-zipkin-http-client`, `tracing-opentelemetry-zipkin-exporter` | enabled only for versions after 5.0.2 |

Accepted breaking changes are recorded in `config/accepted-api-changes.json`.

## CI/CD (GitHub Actions)

| Workflow | Trigger | Does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR to `main`, `master`, `X.Y.x` | `./gradlew check jacocoReport`, Sonar, test report, binary-compat report artifact. On push: `publishToSonatype docs` (snapshots) and GitHub Pages docs. Then calls `graalvm-latest.yml` for native tests |
| `python.yml` | push / PR | `./gradlew pythonCheck -Ppython-ci` on GraalVM 25 |
| `graalvm-latest.yml` | `workflow_call` from Java CI | GraalVM native tests |
| `graalvm-dev.yml` | cron, every other Saturday | Native tests against GraalVM dev builds |
| `release.yml` | GitHub release published | Vulnerability audit (`.github/scripts/vulnerability-audit.sh`), pre-release, `publishToMavenCentral`, provenance, docs, post-release |
| `central-sync.yml`, `publish-snapshot.yml` | `workflow_dispatch` | Manual Maven Central sync / snapshot publish |
| `sonatype.yml` | PR | Sonatype-related PR checks (details not examined) |
| `sonar-pr.yml` | `workflow_dispatch` / PR comment | Sonar analysis for PRs |
| `update-gradle-wrapper.yml` | cron, but only runs in `micronaut-project-template` | Wrapper updates |

Most workflow files are synced from `micronaut-project-template` (see the header comment in each). Dependency updates come from Renovate (`.github/renovate.json`). The release procedure for maintainers is in `README.md`: publish the draft release with a `v`-prefixed tag, watch the Release workflow, then run Maven Central Sync.

## Code style

Checkstyle (`config/checkstyle/checkstyle.xml`), a Spotless license header (`config/spotless.license.java`, `config/HEADER`) and `.editorconfig`. Contributor guidance is in `CONTRIBUTING.md`.
