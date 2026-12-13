---
title: Micronaut Platform
summary: Gradle build that publishes the Micronaut Platform BOM, Gradle version catalog and Maven parent POM, aligning versions of all Micronaut modules.
order: 0
sources:
  - README.md
  - AGENTS.md
  - gradle/libs.versions.toml
---

# Micronaut Platform

This repository publishes the dependency-alignment artifacts of the Micronaut ecosystem: the platform Bill of Materials (`io.micronaut.platform:micronaut-platform`), a Gradle version catalog, and the Maven parent POM (`io.micronaut.platform:micronaut-parent`). Application authors import these to get compatible versions of Micronaut Core and every module (Data, Security, Kafka, gRPC, cloud modules, ...) plus selected third-party libraries.

There is no application code. The whole build is driven by one file, `gradle/libs.versions.toml`, whose prefixes (`managed-`, `boms-`, `parent-`) decide whether a version lands in the BOM, imports a module BOM, or becomes a parent POM property. Custom Gradle tasks in `buildSrc` generate and verify the "Managed Dependencies" guide page and the Platform 5 migration-impact appendix.

Technologies: Gradle (Groovy and Kotlin DSL), Micronaut build convention plugins, Maven POM generation, AsciiDoc guide, GitHub Actions, Renovate.

```mermaid
flowchart LR
    toml["libs.versions.toml"] --> platform["platform: BOM + catalog"]
    toml --> parent["parent: parent POM"]
    modules["Module BOMs"] --> platform
    platform --> central["Maven Central"]
    parent --> central
    central --> apps["Micronaut apps"]
```

## Pages

- [Architecture](architecture.md) - structure, design decisions and directory map of the catalog-driven build.
- [Interfaces](interfaces.md) - published BOM/parent POM and consumed module BOMs, libraries and services.
- [Platform BOM and version catalog](components/platform-bom.md) - how `platform/` builds the BOM, suppressions and accepted regressions.
- [Parent POM](components/parent-pom.md) - how `parent/` generates `micronaut-parent` from a template and `parent-*` versions.
- [Docs generation and migration-impact checks](components/docs-generation.md) - generated guide page and Platform 5 migration appendix verification.
- [Development](development.md) - build commands, Java 25, CI and release workflow.
- [Glossary](glossary.md) - project-specific terms and catalog prefixes.
