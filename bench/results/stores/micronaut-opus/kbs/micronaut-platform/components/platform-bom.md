---
title: Platform BOM and catalog
summary: The :micronaut-platform project - how the BOM and Gradle version catalog are generated from libs.versions.toml, inlining exclusions, suppressions and accepted regressions.
order: 30
sources:
  - platform/build.gradle.kts
  - platform/README.md
  - gradle/libs.versions.toml
  - platform/src/main/migration-impact/platform-5.tsv
  - src/main/docs/guide/introduction.adoc
---

# Platform BOM and catalog

`platform/` (Gradle path `:micronaut-platform`) produces the artifact `io.micronaut.platform:micronaut-platform`. The same coordinates serve two purposes:

- a **Maven BOM** (POM with `<dependencyManagement>`) used through `platform("io.micronaut.platform:micronaut-platform:$v")` or a Maven `import`-scoped dependency;
- a **Gradle version catalog** used through `versionCatalogs { create("mn") { from("io.micronaut.platform:micronaut-platform:$v") } }`, giving aliases such as `mn.micronaut.data.jdbc` (`src/main/docs/guide/introduction.adoc`).

`platform/README.md`: "aggregates other Micronaut BOMs as well as recommended third-party dependencies. New entries can be added in the `gradle/libs.versions.toml` file."

## How it is built

The whole project is configured by one plugin and one extension block in `platform/build.gradle.kts`:

```kotlin
plugins { id("io.micronaut.build.internal.bom") }
micronautBom { ... }
micronautBuild { binaryCompatibility.enabledAfter("5.0.0") }
```

`io.micronaut.build.internal.bom` comes from the external micronaut-build project. From the tasks referenced here it provides at least: `generateCatalogAsToml` (writes `build/version-catalog/libs.versions.toml`, consumed by the root `build.gradle`), `checkVersionCatalogCompatibility` (has `baseline` and `current` file inputs), and a `checkBom` task (mentioned in the comment on the `gradlePluginPortal()` repository). The exact rules the plugin uses to turn `managed-*`/`boms-*` catalog entries into POM properties and dependencies are not visible in this repository.

```mermaid
flowchart LR
    toml["gradle/libs.versions.toml"]
    bom["io.micronaut.build.internal.bom"]
    moduleBoms["module BOMs<br/>resolved from Maven Central"]
    pom["micronaut-platform POM"]
    cat["micronaut-platform version catalog<br/>build/version-catalog/libs.versions.toml"]
    baseline["previous release<br/>BOM and catalog"]
    checks["checkBom<br/>checkVersionCatalogCompatibility"]

    toml --> bom
    moduleBoms -->|"inlined aliases"| bom
    bom --> pom
    bom --> cat
    baseline --> checks
    cat --> checks
    pom --> checks
```

### `micronautBom` configuration

| Setting | Value | Effect (as far as the build script shows) |
|---|---|---|
| `propertyName` | `"platform"` | Name used by the BOM plugin for this BOM's version property; exact property name not determined |
| `extraExcludedProjects` | `"parent"` | Keeps the parent POM project out of the BOM |
| `excludedInlinedAliases` | `boms-kotlin-coroutines`, `kotlinx-coroutines-*`, `reactor`, `reactor-test` | These aliases from imported BOMs are not copied into the generated catalog |
| `excludeFromInlining` | `micronaut-reactor-bom`, `boms-reactor` | Reactor BOM contents are not inlined; reactor and coroutines "are provided by module BOMs" |

## What it manages

From `gradle/libs.versions.toml` at version 5.2.10:

- **72 Micronaut module BOMs** (`boms-micronaut-*`), from `io.micronaut:micronaut-core-bom` (`managed-micronaut-core = "5.2.30"`) through `io.micronaut.views:micronaut-views-bom`. Each version is a `managed-micronaut-*` entry. The full list is in [Interfaces](../interfaces.md#consumes).
- **`boms-junit5`**: `org.junit:junit-bom` 6.1.3 (comment: keep aligned with micronaut-test).
- **Standalone managed libraries** (`managed-*` libraries) for things without a module BOM: `javax.annotation:javax.annotation-api`, `net.java.dev.jna:jna`, `com.google.code.findbugs:jsr305`, `org.projectlombok:lombok`, `org.spockframework:spock-core`, `com.github.spotbugs:spotbugs-annotations`.
- **`managed-maven-native-plugin`** (1.1.12) is a version-only entry; it is reused by the `parent-maven-native-plugin` library alias for the parent POM.

Note that `micronaut-guides-bom`, `micronaut-projectgen-bom`, `micronaut-openrewrite-bom` and `micronaut-sourcegen-bom` are also imported, so the platform covers tooling modules, not only runtime ones.

## Suppressions

The `suppressions { }` block tells the BOM checks which irregularities are known and acceptable.

### `bomAuthorizedGroupIds`
Some third-party BOMs imported transitively declare artifacts outside their own group. The block whitelists those groups for: `opentelemetry-instrumentation-bom`, `opentelemetry-instrumentation-bom-alpha`, `brave-bom`, `zipkin-reporter-bom`, `reactor-bom`, `tools.jackson:jackson-bom` (also allows `com.fasterxml.jackson.core`), and `com.oracle.database.jdbc:ojdbc-bom` (pulled in by micronaut-oraclecloud).

### `dependencies.add(...)`
Specific coordinates such as `io.opentelemetry:opentelemetry-bom:1.65.0` and `io.zipkin.reporter2:zipkin-reporter-bom:3.5.3` are listed. Some OpenTelemetry entries appear twice with different versions (`opentelemetry-bom-alpha` 1.64.0-alpha and 1.50.0-alpha). What the plugin does with this list is not determined from the repository.

### Accepted regressions
`acceptedLibraryRegressions` and `acceptedVersionRegressions` list catalog aliases that have disappeared compared with the baseline release. Groups, with the reasons given in comments:

| Reason | Examples |
|---|---|
| Removed in Micronaut 5.0.0 | `microstream*`, `micronaut-microstream*`, `rxjava2`, `micronaut-rxjava2*`, `micronaut-kubernetes-client-rxjava2` |
| Reactor and Kotlin coroutines managed by module BOMs | `boms-reactor`, `boms-kotlin-coroutines`, `kotlinx-coroutines-*`, `reactor`, `reactor-test` |
| Upstream modules no longer published | OCI SDK modules (`micronaut-oraclecloud-bmc-*`), `micronaut-micrometer-registry-wavefront` (EOL) |
| Upstream restructuring | Netty 4.2 (`netty-iouring`, `netty-http3`, `netty-incubator-codec-http3`), Coherence 5, r2dbc (`reactor-netty-http`, `r2dbc-io-asyncer-mysql`), Neo4j, JUnit 6 (`junit-platform*`) |
| Imported BOM changes | `boms-langchain4j`, `ojdbc8`, `ucp`, Jackson datatype modules |
| Deprecated aliases | `graal`, `graal-sdk`, `graal-svm`; `graalpy-embedding` now shares `graalpy` |
| Temporarily absent | `micronaut-openapi-generator` |

Some groups are written as `"reason".apply { ... }` so the reason string documents the block. Two blocks use the same label "junit-platform has changed in JUnit 6" even though the second one lists Jackson modules.

Accepted regressions must only be declared with `acceptedVersionRegressions.add("x")`, `acceptedLibraryRegressions.add("x")` or `addAll("x", ...)`: the migration-impact verifier scans the build file with regular expressions and fails on any other form (see [Build logic](build-logic.md#migration-impact-appendix)).

## Migration impact metadata

`platform/src/main/migration-impact/platform-5.tsv` is a tab-separated file with the header

`releaseLine  surface  id  acceptedRegressionKind  changeType  sourceOrReason  guidance  document  documentationSuppressionReason`

Each accepted regression needs a row whose `acceptedRegressionKind` (`version`/`library`) and `id` match it; rows with kind `none` document changes that are not accepted regressions. Rows with `document=true` become the user-facing appendix `src/main/docs/guide/platform5MigrationImpact.adoc`. Two tasks are registered in `platform/build.gradle.kts`:

| Task | Group | Purpose |
|---|---|---|
| `updatePlatformMigrationImpactAppendix` | documentation | Regenerates the appendix from the TSV |
| `verifyPlatformMigrationImpactAppendix` | verification | Validates TSV, coverage of every accepted regression, and that the appendix is up to date; `check` depends on it |

## Legacy 4.x workaround

When the project version starts with `4.`, a `doLast` on `generateCatalogAsToml` re-adds a deprecated `jackson-databind` version alias after the `jackson = ` line. At 5.2.10 this branch does not run; the comment says it can be removed after the next major release.

## Changing the platform

1. Edit the `managed-*` version (or add a `boms-*`/`managed-*` library) in `gradle/libs.versions.toml`.
2. If an alias disappears, add an accepted regression with a comment and a TSV row, then run `./gradlew :micronaut-platform:updatePlatformMigrationImpactAppendix`.
3. Check whether `src/main/docs/guide/breaks.adoc` needs an entry (`AGENTS.md`).
4. Run `./gradlew :micronaut-platform:check`.
