---
title: Development, testing and CI
summary: How to build and test micronaut-serialization with Gradle, the TCK/parity test-suite layout, Jakarta JSON-P/JSON-B TCK runs, benchmarks, docs, and the GitHub Actions CI and release pipeline.
order: 80
sources:
  - AGENTS.md
  - settings.gradle.kts
  - gradle.properties
  - buildSrc/src/main/groovy/io.micronaut.build.internal.serde-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.serde-base.gradle
  - buildSrc/src/main/groovy/io.micronaut.build.internal.serde-tck-suite.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/json-tck.yml
  - .github/workflows/python.yml
  - README.md
---

# Development, testing and CI

## Tooling

- Gradle wrapper (`./gradlew`), Gradle settings plugin `io.micronaut.build.shared.settings` 8.1.4 with standardized project names: directory `serde-jackson` is project `:micronaut-serde-jackson` (`settings.gradle.kts`, `AGENTS.md`).
- JDK 25 (CI uses GraalVM 25, `.github/workflows/gradle.yml`). `.sdkmanrc` pins a local JDK.
- Version catalog `gradle/libs.versions.toml`; Micronaut catalogs `mn`, `mnTest`, `mnReactor`, `mnValidation`, `mnLogging` and Oracle Cloud are imported in `settings.gradle.kts`. Current versions: project `3.2.6`, Micronaut `5.2.13`, platform `5.2.1`, Sourcegen `2.2.4`.
- `gradle.properties` enables build cache and parallel builds and opens `jdk.compiler` packages for the Kotlin daemon (KAPT under Java 21+).

## Common commands

| Task | Command |
|---|---|
| Compile one module's tests | `./gradlew -q :micronaut-<module>:compileTestJava :micronaut-<module>:compileTestGroovy` |
| Targeted test | `./gradlew :micronaut-<module>:test --tests 'pkg.ClassTest'` |
| Module tests | `./gradlew :micronaut-<module>:test` |
| Checkstyle (aggregate) | `./gradlew -q cM` |
| Formatting / license headers | `./gradlew -q spotlessCheck` / `spotlessApply` |
| Binary compatibility | `./gradlew -q japiCmp` |
| Docs | `./gradlew -q docs` or `publishGuide` |
| Full CI build | `./gradlew check jacocoReport` |
| Jakarta TCKs | `./gradlew :micronaut-tests:micronaut-jsonp-tck:jakartaJsonpTck`, `:micronaut-tests:micronaut-jsonb-tck:jakartaJsonbTck` |

(From `AGENTS.md` and the workflow files.) Don't use `-q` for test tasks, because it hides test output.

## Convention plugins (`buildSrc`)

| Plugin | Applied to | Effect |
|---|---|---|
| `io.micronaut.build.internal.serde-base` | everything | Maven Central repo, prefer project modules, force the `io.micronaut.sourcegen` version from the catalog |
| `io.micronaut.build.internal.serde-module` | published modules | `serde-base` + Micronaut `module` (publishing, japiCmp, checkstyle) + `convention-nullaway`; POM parent `io.micronaut.serde:micronaut-serde-api` |
| `io.micronaut.build.internal.convention-nullaway` | via `serde-module` | Error Prone + NullAway |
| `io.micronaut.build.internal.serde-tests` | `serde-tck`, `serde-*-tck` (except `serde-jaxb-tck`) | Non-published shared test kits |
| `io.micronaut.build.internal.serde-tck-suite` | `test-suite-*` | Runs `micronaut-serde-tck-tests` on the JUnit Platform suite engine |
| `serde-examples`, `serde-native-examples`, `serde-python-examples` | `doc-examples:*` | Guide examples, native-image tests, Python examples |

## Test architecture

Serde behaviour is checked for **parity**: shared test kits run against Micronaut Serialization and against Jackson Databind, so differences show up as test failures.

| Project | Contents |
|---|---|
| `serde-tck` | Groovy/Spock shared tests (Jackson annotations, records, subtypes, ...) used by format modules' tests |
| `serde-tck-tests` | JUnit test classes (published module, binary compatibility disabled) executed by `test-suite-tck-serde` and `test-suite-tck-jackson-databind` |
| `serde-jackson-tck`, `serde-xml-tck`, `serde-yaml-tck`, `serde-properties-tck`, `serde-jaxb-tck` | Format-specific kits |
| `test-suite-tck-serde` / `test-suite-tck-jackson-databind` | Same TCK on serde vs Jackson Databind |
| `test-suite-xml-jackson-databind`, `test-suite-yaml-serde`, `test-suite-yaml-jackson-databind`, `test-suite-properties-jackson-databind` | Format parity suites |
| `test-suite-jaxb-tck-stax`, `test-suite-jaxb-tck-impl` | JAXB TCK against `serde-stax-xml` and against the JAXB reference implementation (`org.glassfish.jaxb:jaxb-runtime`) |
| `test-suite-http-server-tck-netty` | Micronaut HTTP server TCK with `serde-jackson` (GraalVM native build tools applied) |
| `tests:jsonp-tck`, `tests:jsonb-tck` | Official Jakarta JSON-P 2.1 and JSON-B 3.0 TCKs |

Further conventions:

- `serde-api` tests run with `-Dmicronaut.databind=generated` (`serde-api/build.gradle.kts`).
- In `serde-support` tests, `micronaut-jackson-databind` is substituted by `serde-jackson` so Micronaut runs without Jackson Databind.
- `serde-jackson` has a `nullMarkedSourceGen` source set compiled with NullAway so generated serdes are null-checked, and a JaCoCo config that excludes `$Definition`/`$Introspection` classes.
- When changing generated serde behaviour, add tests that compare generated vs runtime vs Jackson Databind output (`AGENTS.md`).

## Benchmarks and docs

- `benchmarks/` — JMH (`jmh` 1.37) benchmarks: `JacksonBenchmark`, `CborBenchmark`, `FormatComparisonBenchmark`, `PropertyAccessShapeBenchmark`, etc. See `benchmarks/README.md` and `benchmarks/AGENTS.md`.
- `src/main/docs/guide/` — AsciiDoc guide with `toc.yml`; snippets come from `doc-examples/` (Java, Groovy, Kotlin, Kotlin KSP, Python, and per-format variants for BSON, CBOR, JSON-B, Protobuf, StAX/Woodstox XML).

## CI (GitHub Actions)

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR to `master`, `main`, `N.N.x` | `./gradlew check jacocoReport`, Sonar (if token), JUnit report, binary-compatibility report upload; on push also `publishToSonatype docs` and GitHub Pages; then calls `graalvm-latest.yml` for native tests |
| `graalvm-latest.yml`, `graalvm-dev.yml` | called / scheduled (every other Saturday) | Native-image test matrix |
| `json-tck.yml` | push / PR | Runs JSON-P and JSON-B TCKs, collects evidence via `.github/scripts/json-tck-evidence.sh`, publishes results under `tck-results/` on GitHub Pages on push |
| `python.yml` | push / PR | Runs Python examples on GraalVM 25 when a project applies `io.micronaut.build.internal.python` (`pythonCheck`, sharded by `python-ci-shards`) |
| `sonatype.yml` | PR / schedule | Vulnerability audit (`.github/scripts/vulnerability-audit.sh`) |
| `sonar-pr.yml` | manual / comment | Sonar analysis for a reviewed PR |
| `release.yml` | GitHub release published | Builds, publishes and generates docs |
| `central-sync.yml` | manual | Maven Central sync for a given version |
| `publish-snapshot.yml` | manual | `publishToSonatype` |
| `update-gradle-wrapper.yml` | weekly | Wrapper updates |

Most workflow files are synced from `micronaut-project-template` (header comment); edit them there. Releases: publish the draft GitHub release with a `v`-prefixed tag, watch the Release workflow, then trigger Maven Central Sync (`README.md`). Credentials come from GitHub secrets (Sonatype, Develocity, Sonar, GH tokens); their values are not in the repository.
