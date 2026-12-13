---
title: Platform BOM and version catalog
summary: How the platform/ project builds the Micronaut BOM and Gradle version catalog from libs.versions.toml, including suppressions, accepted regressions and authorized BOM groups.
order: 20
sources:
  - platform/build.gradle.kts
  - gradle/libs.versions.toml
  - platform/README.md
---

# Platform BOM and version catalog

`platform/build.gradle.kts` applies `io.micronaut.build.internal.bom` and configures `micronautBom` (`propertyName` = `platform`). The project publishes the `micronaut-platform` artifact (group `io.micronaut.platform`, per the parent POM template) and generates a version catalog (`generateCatalogAsToml`, output `platform/build/version-catalog/libs.versions.toml`, consumed in root `build.gradle`).

## Inputs from the catalog

- `boms-micronaut-*` libraries point at each module's `*-bom` (e.g. `io.micronaut:micronaut-core-bom`, `io.micronaut.data:micronaut-data-bom`); versions come from `managed-micronaut-*` entries. Also `boms-junit5` (`org.junit:junit-bom`).
- `managed-*` standalone libraries: `javax.annotation-api`, `jna`, `jsr305`, `lombok`, `spock-core`, `spotbugs-annotations`.
- Adding an entry means editing `gradle/libs.versions.toml` only.

## Configuration in `platform/build.gradle.kts`

| Setting | Purpose |
|---|---|
| `extraExcludedProjects.add("parent")` | Parent project is not part of the BOM |
| `excludedInlinedAliases`, `excludeFromInlining` | Reactor and Kotlin coroutines aliases are not inlined; provided by module BOMs (`micronaut-reactor-bom`) |
| `bomAuthorizedGroupIds` | Allows imported third-party BOMs (OpenTelemetry, Zipkin Brave/reporter, reactor-bom, jackson-bom, ojdbc-bom) to contribute listed groups |
| `suppressions.dependencies` | Pins coordinates for OpenTelemetry and Zipkin BOM checks |
| `acceptedLibraryRegressions` / `acceptedVersionRegressions` | Aliases allowed to vanish vs. the previous release |
| `binaryCompatibility.enabledAfter("5.0.0")` | Catalog compatibility check baseline |

Accepted-regression groups with stated reasons: microstream and rxJava2 removed in Micronaut 5.0.0, JUnit 6 platform changes, Netty 4.2 incubator moves, Langchain4j BOM no longer imported, Oracle Cloud SDK module removals, wavefront end-of-life, Graal deprecated versions removed, openapi-generator temporarily removed, Neo4j and Coherence 5 changes.

## Non-obvious behaviour

- A workaround applies only when `version` starts with `4.`: it re-appends a `jackson-databind` entry into the generated catalog (`platform/build.gradle.kts:288`). Not relevant to 5.x builds.
- `checkVersionCatalogCompatibility` prints the baseline and current catalog files.
- Every added regression suppression must be mirrored in `platform-5.tsv`; see [Docs generation](docs-generation.md).
- The `checkBom` task needs `gradlePluginPortal()` as a repository (comment in the file).
