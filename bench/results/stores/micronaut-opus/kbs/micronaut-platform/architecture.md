---
title: Architecture
summary: How micronaut-platform is structured - a Gradle build with two published subprojects (platform BOM/catalog, parent POM), buildSrc build logic, and an AsciiDoc guide.
order: 10
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - platform/build.gradle.kts
  - parent/build.gradle.kts
  - buildSrc/build.gradle.kts
  - AGENTS.md
---

# Architecture

micronaut-platform contains no application or library code. It is a **Gradle build that produces Maven metadata**: a Bill of Materials (BOM), a Gradle version catalog, and a Maven parent POM. Each one pins a consistent set of Micronaut module versions (and a few third-party libraries and Maven plugins) so that applications get a combination that has been tested together. `AGENTS.md` says so directly: "Do not add application code to the root project. The root coordinates the build, documentation, and publication setup."

## Context view

```mermaid
flowchart LR
    subgraph users["Consumers"]
        gradleApp["Gradle application builds"]
        mavenApp["Maven application builds"]
        mnPlugins["Micronaut Gradle / Maven plugins"]
    end
    subgraph repo["micronaut-platform"]
        platform["micronaut-platform<br/>BOM + version catalog"]
        parent["micronaut-parent<br/>parent POM"]
        guide["Platform guide (AsciiDoc)"]
    end
    moduleBoms["Micronaut module BOMs<br/>(io.micronaut.*:micronaut-*-bom)"]
    central["Maven Central / Sonatype"]
    mnBuild["micronaut-build Gradle plugins"]
    ghPages["GitHub Pages<br/>micronaut-projects.github.io/micronaut-platform"]
    renovate["Renovate / micronaut-build bot"]

    moduleBoms -->|"imported by version"| platform
    mnBuild -->|"bom, parent, publishing plugins"| repo
    renovate -->|"PRs bumping managed-* versions"| repo
    platform -->|"published"| central
    parent -->|"published"| central
    guide -->|"published"| ghPages
    central --> gradleApp
    central --> mavenApp
    mnPlugins -->|"apply platform automatically"| gradleApp
    mnPlugins -->|"apply platform automatically"| mavenApp
```

- **Consumers** import `io.micronaut.platform:micronaut-platform` as a BOM (`platform(...)` in Gradle, `<scope>import</scope>` in Maven), as a version catalog (`versionCatalogs { create("mn") { from(...) } }`), or inherit `io.micronaut.platform:micronaut-parent` as a Maven `<parent>`. The guide notes that the Micronaut Gradle and Maven plugins add the platform automatically (`src/main/docs/guide/introduction.adoc`).
- **Upstream**: each Micronaut module repository publishes its own BOM (for example `io.micronaut.data:micronaut-data-bom`). This repository references them by version in `gradle/libs.versions.toml`; it does not build them.
- **Build tooling**: the conventions (BOM generation, catalog generation, publishing, docs) come from the external micronaut-build plugins: `io.micronaut.build.shared.settings` 8.2.3 in `settings.gradle` and `io.micronaut.build.internal.publishing` 8.0.1 in `buildSrc/build.gradle.kts`. Their internals are not in this repository.

## Container / component view

```mermaid
flowchart TD
    catalog["gradle/libs.versions.toml<br/>managed-*, parent-*, boms-*"]
    subgraph platformProj["platform/ (:micronaut-platform)"]
        bomPlugin["io.micronaut.build.internal.bom"]
        suppress["micronautBom suppressions<br/>accepted regressions"]
        tsv["src/main/migration-impact/platform-5.tsv"]
    end
    subgraph parentProj["parent/ (:micronaut-parent)"]
        pomPlugin["io.micronaut.build.internal.maven-pom"]
        template["src/pom-template.xml"]
    end
    subgraph buildSrc["buildSrc/"]
        rewrite["RewritePom"]
        impact["PlatformMigrationImpact tasks"]
        mdGuide["Generate/VerifyManagedDependenciesGuide"]
    end
    subgraph root["root project (micronaut-platform-parent)"]
        docs["src/main/docs/guide/*.adoc"]
    end

    catalog --> bomPlugin
    catalog -->|"parent-* versions"| pomPlugin
    pomPlugin --> rewrite
    template --> rewrite
    suppress --> impact
    tsv --> impact
    impact -->|"writes platform5MigrationImpact.adoc"| docs
    bomPlugin -->|"build/version-catalog/libs.versions.toml"| mdGuide
    rewrite -->|"pom-default.xml"| mdGuide
    catalog --> mdGuide
    mdGuide -->|"managedDependencies.adoc include"| docs
```

| Part | Gradle path | Published as | Page |
|---|---|---|---|
| Platform BOM and version catalog | `:micronaut-platform` (`platform/`) | `io.micronaut.platform:micronaut-platform` | [Platform BOM and catalog](components/platform-bom.md) |
| Maven parent POM | `:micronaut-parent` (`parent/`) | `io.micronaut.platform:micronaut-parent` | [Parent POM](components/parent-pom.md) |
| Build logic | `buildSrc/` | not published | [Build logic (buildSrc)](components/build-logic.md) |
| Guide | root project, `src/main/docs/guide/` | GitHub Pages | [Development](development.md) |

Project names are standardized by `useStandardizedProjectNames = true` in `settings.gradle`: the directories `platform` and `parent` become `:micronaut-platform` and `:micronaut-parent` (the root `build.gradle` references them by those names).

## Key design decisions

### One TOML file is the source of truth
All versions live in `gradle/libs.versions.toml`, and naming prefixes decide where an entry ends up:

| Prefix | Section | Ends up in |
|---|---|---|
| `managed-` | `[versions]` and `[libraries]` | Platform BOM (as properties and managed dependencies) and the generated catalog |
| `boms-` | `[libraries]` | Imported into the platform BOM; also used by the managed dependencies guide |
| `parent-` | `[versions]` and `[libraries]` | Parent POM `<properties>` as `<name>.version`; libraries exist "so that Renovatebot can update them" |
| anything else | | "used by Micronaut but will not appear in the BOM" (no such entries at this commit) |

This keeps upgrades mechanical: Renovate (`.github/renovate.json`) opens one PR per `io.micronaut*:micronaut-*-bom` release and auto-merges patch/minor updates once checks pass.

### Accepted regressions are explicit and documented
The micronaut-build BOM plugin compares the new BOM/catalog with the previous release (`checkVersionCatalogCompatibility`, `binaryCompatibility.enabledAfter("5.0.0")` in `platform/build.gradle.kts`). Removing an alias is a failure unless it is listed in `acceptedLibraryRegressions` / `acceptedVersionRegressions`. Every such entry must also have a row in `platform/src/main/migration-impact/platform-5.tsv`; `verifyPlatformMigrationImpactAppendix` (wired into `check`) fails otherwise. This makes "we dropped X from the platform" a reviewed and user-documented change.

### The parent POM is a template, not a Gradle-generated POM
Gradle's `java-platform` publication cannot express Maven `<build><pluginManagement>`, profiles or properties, so the parent publication's generated POM is overwritten by `RewritePom` from the hand-written `parent/src/pom-template.xml`. Versions are injected from `parent-*` catalog entries and from the properties of the gRPC and Picocli module BOMs. See [Parent POM](components/parent-pom.md).

### Documentation is generated and verified
The "Managed Dependencies" guide page is generated from the catalog, the generated catalog and the generated parent POM on each docs build, and `check` verifies its structure. The "Platform 5 Migration Impact" appendix is generated from the TSV and committed; `check` fails if it is stale.

### Synced files belong to the template
`.github/workflows/*`, `MAINTAINING.md`, checkstyle config and similar files carry a "Do not edit this file directly" header and are synced from `micronaut-project-template` (`MAINTAINING.md`, "Files sync"). Local changes to them are overwritten.

## Directory layout

| Path | Contents |
|---|---|
| `settings.gradle` | Includes `platform` and `parent`; applies `io.micronaut.build.shared.settings`, imports the Micronaut catalog, adds snapshot repo |
| `build.gradle` | Root project: `io.micronaut.build.internal.parent`; registers `generateManagedDependenciesGuide` / `verifyManagedDependenciesGuide` |
| `gradle.properties` | `projectVersion=5.2.10`, `projectGroup=io.micronaut.platform`, guide title and GitHub slug |
| `gradle/libs.versions.toml` | All managed versions |
| `platform/` | BOM project, suppressions, migration-impact TSV |
| `parent/` | Parent POM project and `src/pom-template.xml` |
| `buildSrc/` | Custom Gradle tasks and the `io.micronaut.build.internal.maven-pom` convention plugin |
| `src/main/docs/guide/` | AsciiDoc guide; `toc.yml` is the navigation |
| `config/` | Checkstyle, license header (synced) |
| `.github/` | Workflows, Renovate config, release/audit scripts |
| `.agents/`, `.clinerules/`, `.github/instructions/` | Guidance files for AI coding tools; not part of the build |
