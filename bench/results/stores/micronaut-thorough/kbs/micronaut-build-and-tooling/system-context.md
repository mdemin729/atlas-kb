---
title: System context
summary: C4 level 1 of Micronaut build and tooling - who uses the build, generation and test tooling, which external systems it touches, and what crosses the system boundary.
order: 10
sources:
  - micronaut-build/index.md
  - micronaut-build/interfaces.md
  - micronaut-gradle-plugin/architecture.md
  - micronaut-platform/architecture.md
  - micronaut-starter/architecture.md
  - micronaut-sourcegen/architecture.md
  - micronaut-test/architecture.md
  - micronaut-openapi/architecture.md
  - micronaut-json-schema/architecture.md
---

# System context

"Micronaut build and tooling" is the set of eight repositories that build, generate and test Micronaut projects. None of them is a long-running business service. They are Gradle plugins, BOMs, compile-time libraries, test extensions and one generator exposed as a CLI and a stateless HTTP API (the `launch.micronaut.io` Launch API).

## People and systems around it

```mermaid
flowchart LR
    maint["Micronaut maintainers and CI"]
    author["Application and library authors"]
    subgraph sys["Micronaut build and tooling"]
        internal["Internal build: micronaut-build"]
        userbuild["User build: micronaut-gradle-plugin, micronaut-platform"]
        gen["Generation: micronaut-starter, micronaut-sourcegen, micronaut-openapi, micronaut-json-schema"]
        testing["Testing: micronaut-test"]
    end
    central["Maven Central and Sonatype"]
    develocity["develocity.micronaut.io"]
    github["GitHub API"]
    docker["Docker daemon and GraalVM"]
    modules["Other Micronaut modules and their BOMs"]
    maint -->|"apply internal plugins"| internal
    author -->|"apply plugins, import BOM, run mn, call Launch API"| userbuild
    author --> gen
    author -->|"test classpath"| testing
    sys -->|"publish artifacts"| central
    internal -->|"build scans and cache"| develocity
    internal -->|"tags, git includes"| github
    gen -->|"workflow and secrets calls"| github
    userbuild -->|"image and native builds"| docker
    modules -->|"module BOMs consumed by the platform"| userbuild
```

| Actor or external system | Interaction | Source |
|---|---|---|
| Micronaut maintainers, CI | Load `io.micronaut.build.internal.*` plugins from the `buildscript` classpath of every Micronaut repository; release to Maven Central | [micronaut-build › Architecture](../micronaut-build/architecture.md) |
| Application and library authors | Apply `io.micronaut.application` / `io.micronaut.library`, import the platform BOM or catalog, inherit `micronaut-parent`, use `@MicronautTest`, run `mn`, call Launch | [micronaut-gradle-plugin › Architecture](../micronaut-gradle-plugin/architecture.md), [micronaut-platform › Architecture](../micronaut-platform/architecture.md) |
| Maven Central / Sonatype | Publishing target of all eight repositories; source of every BOM and plugin jar | [micronaut-build › Interfaces](../micronaut-build/interfaces.md), [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md) |
| `develocity.micronaut.io` | Build scans and remote cache used by the internal plugins | [micronaut-build › Interfaces](../micronaut-build/interfaces.md) |
| GitHub | micronaut-build reads tags and git includes; micronaut-starter calls `api.github.com` (create repo, secrets, workflow runs) | [micronaut-starter › Interfaces](../micronaut-starter/interfaces.md) |
| Docker daemon, GraalVM `native-image` | Used at execution time by the docker and graalvm plugins | [micronaut-gradle-plugin › Interfaces](../micronaut-gradle-plugin/interfaces.md) |
| `analytics` service | Optional sink for Launch usage reports (`POST /analytics/report`) | [micronaut-starter › Interfaces](../micronaut-starter/interfaces.md) |
| Oracle Database (JDBC) | Optional schema discovery source for the JSON Schema generator | [micronaut-json-schema › Architecture](../micronaut-json-schema/architecture.md) |
| Other Micronaut modules (core, data, security, serde, test-resources, aot, ...) | Not in this system. The platform imports their `*-bom` artifacts; the plugins resolve their runtime jars | [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md) |

## What crosses the boundary

- **Maven coordinates.** Almost everything: plugin jars, BOMs, annotation processors and libraries. See [Integration](integration.md).
- **HTTP.** Only the Launch REST API and its outbound calls to GitHub and `analytics`.
- **CLI.** The `mn` command from micronaut-starter.
- **Generated artifacts.** Projects (zip/filesystem), `META-INF/swagger` specs, `META-INF/schemas/*.schema.json`, and generated Java/Kotlin/Groovy source or class files.

Parts of the system are internally layered; see [Containers](containers.md).
