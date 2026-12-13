---
title: Architecture
summary: Structure of the Micronaut Platform build - catalog-driven generation of the platform BOM, Gradle version catalog and Maven parent POM, plus the guide - and how directories map to them.
order: 10
sources:
  - settings.gradle
  - build.gradle
  - gradle/libs.versions.toml
  - platform/build.gradle.kts
  - parent/build.gradle.kts
  - AGENTS.md
---

# Architecture

This repository contains no runtime application code. It is a Gradle build that turns one file, `gradle/libs.versions.toml`, into published artifacts: the **platform BOM** (`io.micronaut.platform:micronaut-platform`), a **Gradle version catalog**, and the **Maven parent POM** (`io.micronaut.platform:micronaut-parent`). It also builds the guide at `src/main/docs/guide/`.

## Context view

```mermaid
flowchart LR
    maintainers["Maintainers / Renovate"] -->|"edit versions"| repo["micronaut-platform repo"]
    repo -->|"publishes BOM, catalog, parent POM"| central["Maven Central"]
    repo -->|"snapshots"| snap["Sonatype snapshots"]
    repo -->|"guide"| pages["GitHub Pages docs"]
    modules["Micronaut module repos (core, data, security, ...)"] -->|"publish *-bom artifacts"| central
    central -->|"module BOMs imported"| repo
    apps["Micronaut applications"] -->|"import BOM / catalog / use parent"| central
```

Users are Micronaut application and library authors who import the BOM, use the catalog (Gradle) or inherit `micronaut-parent` (Maven). The platform depends on each Micronaut module's own `*-bom` artifact, plus a few third-party libraries.

## Containers / components

```mermaid
flowchart TD
    toml["gradle/libs.versions.toml"]
    subgraph build["Gradle build (settings.gradle includes platform, parent)"]
        platform["platform: BOM + catalog (io.micronaut.build.internal.bom)"]
        parent["parent: parent POM (io.micronaut.build.internal.maven-pom)"]
        root["root: guide + managed-deps verification"]
        buildsrc["buildSrc: custom tasks"]
    end
    toml --> platform
    toml --> parent
    platform -->|"generateCatalogAsToml"| root
    parent -->|"rewritePomFile"| root
    buildsrc --> root
    buildsrc --> platform
    root --> guide["src/main/docs/guide (AsciiDoc)"]
```

| Component | Responsibility | Page |
|---|---|---|
| `platform/` | Aggregates module BOMs and managed libraries into the BOM and generated catalog; enforces regression checks | [Platform BOM](components/platform-bom.md) |
| `parent/` | Generates the Maven parent POM from `src/pom-template.xml` and `parent-*` catalog entries | [Parent POM](components/parent-pom.md) |
| root + `buildSrc/` + `src/main/docs/guide` | Generates and verifies the "Managed Dependencies" guide page and the Platform 5 migration impact appendix | [Docs generation](components/docs-generation.md) |

## Key design decisions

- **Single source of truth.** All versions live in `gradle/libs.versions.toml`. Prefix conventions drive behaviour: `managed-*` versions become BOM `<properties>`, `boms-*` libraries are imported BOMs, `parent-*` versions feed the parent POM as `<name>.version` properties (`AGENTS.md`, comments in the toml).
- **Convention plugins do the heavy lifting.** `platform/build.gradle.kts` applies `io.micronaut.build.internal.bom` and only configures `micronautBom { ... }`; the plugin comes from the shared `io.micronaut.build.shared.settings` plugin (version 8.2.3, `settings.gradle`), not from this repo.
- **Regressions must be declared.** The BOM check fails when a library/version alias disappears versus the previous release, unless listed in `acceptedLibraryRegressions` / `acceptedVersionRegressions`. Each has a rationale comment and a row in `platform/src/main/migration-impact/platform-5.tsv`, enforced by `verifyPlatformMigrationImpactAppendix`.
- **No application code in the root project** (`AGENTS.md`); the root coordinates build, docs and publication.
- **Binary compatibility** of the catalog is checked only after 5.0.0 (`binaryCompatibility.enabledAfter("5.0.0")`).
- CI workflows are synchronized from `micronaut-project-template` and should not be edited locally.

## Directory map

| Path | Contents |
|---|---|
| `gradle/libs.versions.toml` | Managed versions and libraries |
| `platform/` | BOM project, `platform/src/main/migration-impact/platform-5.tsv` |
| `parent/` | `build.gradle.kts`, `src/pom-template.xml` |
| `buildSrc/` | Kotlin/Java tasks: `GenerateManagedDependenciesGuide`, `VerifyManagedDependenciesGuide`, `PlatformMigrationImpact`, `RewritePom`, `PomExtension` |
| `src/main/docs/guide/` | Guide sources, `toc.yml` |
| `.github/` | Workflows, scripts (vulnerability audit, SBOM, risk tier), Renovate config |
| `.agents/`, `.clinerules/`, `AGENTS.md` | Agent guidance |

See also [Development](development.md) and [Interfaces](interfaces.md).
