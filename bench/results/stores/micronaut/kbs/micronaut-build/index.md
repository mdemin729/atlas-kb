---
title: micronaut-build overview
summary: Internal Gradle plugin suite (io.micronaut.build.internal) that standardizes compilation, BOMs, docs, quality, binary compatibility and publishing for all Micronaut repositories.
order: 0
sources:
  - README.md
  - AGENTS.md
  - micronaut-gradle-plugins/build.gradle.kts
---

# micronaut-build

`micronaut-build` is the shared build infrastructure of the Micronaut framework organisation. It publishes Gradle plugins to Maven Central (`io.micronaut.build.internal:micronaut-gradle-plugins`, plus `micronaut-kotlin-build-plugins`) that Micronaut repositories load from their `buildscript` classpath. The project states they are not for use in end-user projects.

The plugins configure Java/Groovy/Kotlin compilation, the Micronaut core BOM as a platform, Checkstyle/Spotless/Jacoco/Sonar, NullAway, Develocity build scans and caching, Maven publishing and signing to Sonatype, BOM and version-catalog generation, japicmp binary-compatibility checks, and a full Asciidoc documentation pipeline (guide, config reference, aggregated javadoc). Experimental parts include Python (Pyronaut) compilation and lambda desugaring.

Version 8.2.9 requires JDK 25. The code is mostly Java and Groovy, with convention plugins in Kotlin DSL under `buildSrc`.

```mermaid
flowchart LR
    repos["Micronaut repositories"] -->|"apply plugins"| mb["micronaut-build"]
    mb -->|"publishes"| central["Maven Central"]
    mb -->|"scans, cache"| dv["develocity.micronaut.io"]
    mb -->|"tags, git include"| gh["GitHub"]
    mb -->|"BOM platform"| core["Micronaut core BOMs"]
```

## Pages

- [Architecture](architecture.md): modules, plugin layering, design decisions, directory map.
- [Interfaces](interfaces.md): published artifacts and plugin IDs; consumed artifacts, services, secrets.
- [Plugin catalog](components/plugin-catalog.md): every plugin ID, its class, and the `micronautBuild` extension options.
- [BOM and version catalogs](components/bom-and-version-catalogs.md): BOM/catalog generation, inlining, compatibility checks, catalog updates.
- [Docs engine](components/docs-engine.md): documentation task pipeline, macros, snippet lookup.
- [Runtime flows](flows.md): settings bootstrap, binary compatibility check, release.
- [Development](development.md): build, test, CI, signing and publishing.
