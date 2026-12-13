---
title: System context
summary: C4 level 1 view of Micronaut build and tooling - who uses it, which external systems surround it, and what crosses the boundary (Maven artifacts, Gradle plugins, generated projects, specs and sources).
order: 10
sources:
  - micronaut-build/index.md
  - micronaut-build/architecture.md
  - micronaut-gradle-plugin/architecture.md
  - micronaut-platform/architecture.md
  - micronaut-starter/architecture.md
  - micronaut-test/architecture.md
  - micronaut-openapi/architecture.md
  - micronaut-json-schema/architecture.md
  - micronaut-sourcegen/architecture.md
---

# System context

"Micronaut build and tooling" is the set of repositories that build, generate and test Micronaut projects. Almost none of it is a running service: the parts are Gradle plugins, BOMs, annotation processors and test libraries that execute inside a developer's or CI's build. The one deployed service is the Launch API of `micronaut-starter`.

## Context diagram

```mermaid
flowchart LR
    appdev["Micronaut application developer"]
    maint["Micronaut maintainers and CI"]
    subgraph sys["Micronaut build and tooling"]
        build["micronaut-build"]
        gplugin["micronaut-gradle-plugin"]
        platform["micronaut-platform"]
        starter["micronaut-starter"]
        sourcegen["micronaut-sourcegen"]
        mtest["micronaut-test"]
        openapi["micronaut-openapi"]
        jsonschema["micronaut-json-schema"]
    end
    central["Maven Central and Sonatype"]
    develocity["develocity.micronaut.io"]
    github["GitHub API and OAuth"]
    docker["Docker daemon and GraalVM"]
    core["Micronaut core and module BOMs (other repositories)"]
    appdev -->|"applies plugins, imports BOM, runs mn or Launch"| sys
    maint -->|"build conventions, releases"| build
    sys -->|"publishes artifacts"| central
    build -->|"build scans, remote cache"| develocity
    starter -->|"repo creation, secrets, workflow runs"| github
    gplugin -->|"image builds"| docker
    core -->|"module BOMs, inject, processor libraries"| sys
```

## People

| Actor | Interaction | Evidence |
|---|---|---|
| Application developer | Applies `io.micronaut.application` / `io.micronaut.library`, imports the platform BOM or catalog, uses `@MicronautTest`, annotates controllers or beans for spec/schema generation, creates projects with `mn` or Launch | [gradle-plugin index](../micronaut-gradle-plugin/index.md), [platform index](../micronaut-platform/index.md), [test index](../micronaut-test/index.md), [starter index](../micronaut-starter/index.md) |
| Micronaut maintainer / CI | Loads `io.micronaut.build.internal` plugins in every Micronaut repository, edits `gradle/libs.versions.toml` in the platform, releases | [build architecture](../micronaut-build/architecture.md), [platform architecture](../micronaut-platform/architecture.md) |
| UI and curl clients | Call the Launch REST API; the React UI is in a separate repository | [starter architecture](../micronaut-starter/architecture.md) |

## External systems

| System | Relation | Source |
|---|---|---|
| Maven Central / Sonatype staging and snapshots | Target of every publication; `micronaut-build` carries the publishing and signing logic | [build interfaces](../micronaut-build/interfaces.md) |
| `develocity.micronaut.io` | Build scans and remote cache, configured by `micronaut-build` (the platform README names `ge.micronaut.io`) | [build interfaces](../micronaut-build/interfaces.md), [platform interfaces](../micronaut-platform/interfaces.md) |
| GitHub (`github-api-v3`, `github-oauth`) | Starter's generated-project workflow integration; `micronaut-build` reads tags for the docs release dropdown | [starter interfaces](../micronaut-starter/interfaces.md), [build interfaces](../micronaut-build/interfaces.md) |
| `analytics` service | Optional sink for Launch usage reports | [starter interfaces](../micronaut-starter/interfaces.md) |
| Docker daemon, GraalVM native-image | Used by Gradle plugin tasks at execution time | [gradle-plugin interfaces](../micronaut-gradle-plugin/interfaces.md) |
| Oracle Database (JDBC) | Optional schema discovery source for JSON Schema record generation | [json-schema interfaces](../micronaut-json-schema/interfaces.md) |
| `cdn.jsdelivr.net` | Build-time download of Swagger UI, ReDoc and similar bundles | [openapi interfaces](../micronaut-openapi/interfaces.md) |
| Micronaut core, module BOMs, Test Resources, AOT | Other Micronaut repositories outside this system, consumed as Maven artifacts | [platform interfaces](../micronaut-platform/interfaces.md), [gradle-plugin interfaces](../micronaut-gradle-plugin/interfaces.md) |

## What crosses the boundary

| Direction | Artifact | Examples |
|---|---|---|
| Out | Gradle plugins | `io.micronaut.application`, `io.micronaut.build.internal.*` |
| Out | BOMs, catalog, parent POM | `io.micronaut.platform:micronaut-platform`, `micronaut-parent` |
| Out | Libraries and processors | `micronaut-test-*`, `micronaut-openapi`, `micronaut-json-schema-*`, `micronaut-sourcegen-*` |
| Out | Generated projects | zip from `GET /create/{type}/{name}` or `mn create-app` |
| Out | Generated build outputs | `META-INF/swagger/*.yml`, `META-INF/schemas/*.schema.json`, generated Java/Kotlin sources |
| In | Module BOMs and runtime libraries | `micronaut-core-bom`, `micronaut-data-bom`, `micronaut-inject`, AOT and Test Resources artifacts |

See [Containers](containers.md) for the parts and [Integration](integration.md) for the contracts.
