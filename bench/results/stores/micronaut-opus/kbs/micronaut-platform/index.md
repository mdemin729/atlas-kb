---
title: Micronaut Platform
summary: Gradle build that publishes the Micronaut Platform BOM and version catalog (io.micronaut.platform:micronaut-platform) and the Maven parent POM (micronaut-parent).
order: 0
sources:
  - README.md
  - AGENTS.md
  - gradle.properties
  - settings.gradle
  - gradle/libs.versions.toml
---

# Micronaut Platform

micronaut-platform publishes the **Micronaut Platform**: one set of versions for all Micronaut framework modules that have been tested together. It ships two Maven artifacts. `io.micronaut.platform:micronaut-platform` is a Bill of Materials (BOM) and also a Gradle version catalog. `io.micronaut.platform:micronaut-parent` is a Maven parent POM that inherits the BOM and adds plugin management and profiles. Applications import the BOM or catalog directly, or get it automatically from the Micronaut Gradle and Maven plugins. This checkout is version 5.2.10, which pins `micronaut-core` 5.2.30.

The repository contains no application code. Almost everything is driven by one file, `gradle/libs.versions.toml`, in which the prefixes `boms-`, `managed-` and `parent-` decide what ends up in which artifact. The external micronaut-build Gradle plugins generate and publish the artifacts. A small `buildSrc` adds three things: a rewriter that turns a hand-written POM template into the parent POM, a check that every alias removed from the platform is recorded in migration-impact metadata, and a generator for the guide's managed dependency matrix.

Most changes are version bumps, opened by Renovate when a Micronaut module releases a new BOM. Removals are allowed only as "accepted regressions", and each one is documented for users.

**Technologies:** Gradle 9.9.3 (Kotlin and Groovy DSL), Java/Kotlin 25 in `buildSrc`, micronaut-build plugins 8.x, Maven POM/BOM, Gradle version catalogs (TOML, parsed with tomlj), AsciiDoc guide, GitHub Actions, Renovate, Sonatype/Maven Central.

```mermaid
flowchart LR
    moduleBoms["Micronaut module BOMs<br/>(micronaut-core-bom, micronaut-data-bom, ...)"]
    renovate["Renovate"]
    subgraph repo["micronaut-platform repository"]
        toml["gradle/libs.versions.toml"]
        platform["micronaut-platform<br/>BOM + catalog"]
        parent["micronaut-parent<br/>parent POM"]
        guide["Guide"]
    end
    central["Maven Central"]
    pages["GitHub Pages"]
    apps["Micronaut applications<br/>(Gradle and Maven)"]

    renovate -->|"version bump PRs"| toml
    moduleBoms -->|"imported"| platform
    toml --> platform
    toml --> parent
    platform --> central
    parent --> central
    guide --> pages
    central --> apps
```

## Pages

- [Architecture](architecture.md): how micronaut-platform is structured - a Gradle build with two published subprojects (platform BOM/catalog, parent POM), buildSrc build logic, and an AsciiDoc guide.
- [Interfaces](interfaces.md): what micronaut-platform publishes (micronaut-platform BOM/catalog, micronaut-parent POM, guide) and what it consumes (72 Micronaut module BOMs, JUnit BOM, managed libraries, Maven plugins, build services).
- [Platform BOM and catalog](components/platform-bom.md): the :micronaut-platform project - how the BOM and Gradle version catalog are generated from libs.versions.toml, inlining exclusions, suppressions and accepted regressions.
- [Parent POM](components/parent-pom.md): the :micronaut-parent project - how io.micronaut.platform:micronaut-parent is produced from pom-template.xml, which properties are injected, and what plugin management Maven apps inherit.
- [Build logic (buildSrc)](components/build-logic.md): custom Gradle tasks in buildSrc - RewritePom, the Platform 5 migration-impact appendix generator/verifier, and the managed dependencies guide generator/verifier - with their inputs and failure rules.
- [Flows](flows.md): sequence diagrams for the main scenarios - a module BOM upgrade landing in the platform, building the parent POM, generating the guide, and the release pipeline.
- [Development](development.md): how to build, verify and release micronaut-platform - required JDK/Gradle, Gradle tasks, guide structure, CI workflows, snapshots and repository conventions.
- [Glossary](glossary.md): definitions of BOM, version catalog, managed-/parent-/boms- prefixes, accepted regressions, inlining, migration impact and other terms used in micronaut-platform.
