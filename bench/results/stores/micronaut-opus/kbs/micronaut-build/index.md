---
title: micronaut-build
summary: Internal Gradle plugin suite (io.micronaut.build.internal) that standardises how every Micronaut framework repository builds, tests, documents, generates BOMs/catalogs and publishes to Maven Central.
order: 0
sources:
  - README.md
  - AGENTS.md
  - settings.gradle.kts
  - micronaut-gradle-plugins/build.gradle.kts
  - micronaut-kotlin-build-plugins/build.gradle.kts
---

# micronaut-build

micronaut-build publishes the **internal Gradle plugins used by the Micronaut framework's own repositories** (micronaut-core, micronaut-data, micronaut-aws and the rest of `micronaut-projects`). The README states plainly that they are "not intended to be used in user's projects". Applying a handful of plugin IDs (`io.micronaut.build.shared.settings` in settings, `io.micronaut.build.internal.parent` on the root, `…module` or `…bom` on subprojects) gives a repository the shared conventions: Java/Groovy/Kotlin compilation defaults, Spock or JUnit tests, Checkstyle/Spotless/Jacoco/Sonar quality checks, japicmp binary-compatibility checks against the previous release, BOM plus Gradle version catalog generation, signed publishing to Maven Central, Develocity build scans and caching, and the Asciidoc user-guide toolchain.

The repository builds two Maven artifacts under group `io.micronaut.build.internal`: `micronaut-gradle-plugins` (21 plugins plus the docs engine and guide templates) and `micronaut-kotlin-build-plugins` (Kotlin, Kapt, KSP). It contains no runtime service. Its code runs inside downstream Gradle builds, and the only network traffic it causes comes from tasks that talk to Maven Central/Sonatype, the GitHub API and Develocity.

Changes here count as build-infrastructure changes. A small change in behaviour reaches every Micronaut repository on its next plugin upgrade, so publishing coordinates, plugin IDs, generated default versions and docs assets are treated as release-sensitive (see `AGENTS.md`).

**Main technologies:** Java 25 and Groovy (plugin code), Kotlin DSL (`buildSrc` conventions), Gradle 9 plugin APIs (`java-gradle-plugin`, TestKit), Spock, Asciidoctorj and grails-gdoc-engine, Maven model builder, tomlj, japicmp, nexus-publish, Develocity, Sonar, GitHub Actions.

## Context

```mermaid
flowchart LR
    repos["Micronaut repositories<br/>settings.gradle and build scripts"]
    subgraph mb["micronaut-build"]
        core["micronaut-gradle-plugins"]
        kotlin["micronaut-kotlin-build-plugins"]
    end
    central["Maven Central / Sonatype"]
    gh["GitHub API"]
    dv["Develocity"]
    sonar["SonarCloud"]

    repos -->|"apply io.micronaut.build.*"| core
    repos -->|"apply kotlin plugins"| kotlin
    kotlin --> core
    core -->|"resolve, baseline, publish"| central
    core -->|"tags for docs dropdown"| gh
    core -->|"build scans, cache"| dv
    core -->|"analysis config"| sonar
    mb -->|"published to"| central
```

## Pages

- [Architecture](architecture.md): C4-style view of micronaut-build. Covers the two published Gradle plugin artifacts, how the plugins layer (settings → base → common → module/bom/parent), the external systems involved and the directory layout.
- [Interfaces](interfaces.md): what micronaut-build provides (two Maven artifacts, 24 Gradle plugin IDs, DSL extensions, tasks) and what it consumes (Gradle plugins, Micronaut artifacts it adds to downstream builds, GitHub/Sonatype/Develocity endpoints, secrets).
- [Settings plugins](components/settings-plugins.md): how `io.micronaut.build.shared.settings` and the Develocity plugin set up a Micronaut build at settings time. Covers version detection, catalog imports, project renaming, Nexus publishing, build cache and build scans.
- [Module conventions](components/module-conventions.md): what the base, java-base, common, base-module, module, aot-module, quality, nullaway, python, Kotlin and related plugins configure on a Micronaut library subproject, plus the `micronautBuild` project extension.
- [BOM and version catalogs](components/bom-and-catalogs.md): how the bom plugin turns a project's `libs.versions.toml` (`managed-`/`boms-` aliases) into a published Maven BOM plus a Gradle version catalog. Also covers nested catalog/BOM inlining, POM checks and the catalog update tasks.
- [Publishing and binary compatibility](components/publishing-and-compat.md): how Micronaut modules are published (POM metadata, signing, the Build/External repositories, Nexus staging, the Maven Central Publisher API bundle) and how the japicmp-based binary compatibility check finds and compares a baseline.
- [Documentation plugin](components/docs.md): the docs plugin and engine that build every Micronaut user guide. Covers the task chain (`publishGuide` → `assembleDocs` → `docs`), the configuration-properties reference, aggregated javadoc, the releases dropdown and the Asciidoctor macros (`snippet`, `dependency`, `api`, …).
- [Flows](flows.md): sequence diagrams of the key runtime scenarios: settings evaluation of a downstream build, the binary compatibility check, BOM/catalog generation, and publishing to Maven Central (bundle API and Nexus staging).
- [Development](development.md): how to build, test (unit and TestKit functional tests), version and release micronaut-build itself. Covers Java 25, the Gradle wrapper, `buildSrc` conventions, the CI and release workflows and the required secrets.
- [Glossary](glossary.md): project-specific terms used across micronaut-build, such as `managed-`/`boms-` aliases, `mn` catalogs, baseline, inlining, standardized project names, Pyronaut, test suites and `DefaultVersions`.
