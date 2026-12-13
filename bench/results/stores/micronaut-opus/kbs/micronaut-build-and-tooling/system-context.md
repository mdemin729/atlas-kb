---
title: System context
summary: C4 level 1 for Micronaut build and tooling - who uses it (framework maintainers, application developers, Launch UI), which external systems it depends on, and what crosses the boundary.
order: 10
sources:
  - micronaut-build/index.md
  - micronaut-build/architecture.md
  - micronaut-build/interfaces.md
  - micronaut-gradle-plugin/architecture.md
  - micronaut-gradle-plugin/interfaces.md
  - micronaut-platform/architecture.md
  - micronaut-platform/interfaces.md
  - micronaut-starter/architecture.md
  - micronaut-starter/interfaces.md
  - micronaut-sourcegen/architecture.md
  - micronaut-test/architecture.md
  - micronaut-openapi/architecture.md
  - micronaut-json-schema/architecture.md
---

# System context

"Micronaut build and tooling" is everything that builds, generates and tests Micronaut projects. It is almost entirely **build-time and compile-time software**: Gradle plugins, a BOM/version catalog, annotation processors, code generators and test-framework extensions. The one deployed service is Micronaut Launch, the project generator API from [micronaut-starter](../micronaut-starter/architecture.md).

The system serves two audiences that rarely overlap:

- **Micronaut framework maintainers** build the framework's own module repositories with the internal plugin suite from [micronaut-build](../micronaut-build/index.md). The README says those plugins are "not intended to be used in user's projects".
- **Micronaut application developers** create projects with Launch or the `mn` CLI, build them with the public [Micronaut Gradle plugins](../micronaut-gradle-plugin/index.md), get versions from the [Micronaut Platform BOM](../micronaut-platform/index.md), and put the processors, generators and test extensions (sourcegen, openapi, json-schema, test) on their classpaths.

## Context diagram

```mermaid
flowchart LR
    maint["Micronaut framework maintainers<br/>and their CI workflows"]
    appdev["Application developers"]
    launchUi["Launch UI<br/>micronaut-starter-ui, React SPA"]
    subgraph sys["Micronaut build and tooling"]
        buildTools["Build tooling<br/>micronaut-build, micronaut-gradle-plugin,<br/>micronaut-platform"]
        gen["Generation<br/>micronaut-starter, micronaut-sourcegen,<br/>micronaut-openapi, micronaut-json-schema"]
        testLib["Testing<br/>micronaut-test"]
    end
    central["Maven Central / Sonatype<br/>Gradle Plugin Portal"]
    gh["GitHub API and repos"]
    dv["Develocity, SonarCloud"]
    tools["Docker, GraalVM native-image,<br/>Micronaut AOT CLI, Test Resources server"]
    core["Micronaut core and module repos<br/>micronaut-core, micronaut-data, ..."]
    analytics["analytics service"]
    oracle["Oracle Database"]

    maint -->|"apply io.micronaut.build.* plugins"| buildTools
    appdev -->|"mn CLI, curl"| gen
    launchUi -->|"HTTP GET"| gen
    appdev -->|"apply io.micronaut.application etc."| buildTools
    appdev -->|"@MicronautTest, @Builder, @JsonSchema"| testLib
    sys -->|"publish artifacts, resolve deps"| central
    buildTools -->|"tags, includeGit"| gh
    buildTools -->|"build scans, analysis"| dv
    buildTools -->|"build images, native, AOT"| tools
    core -->|"module BOMs, configuration schemas"| sys
    gen -->|"POST /analytics/report"| analytics
    gen -->|"JDBC schema discovery"| oracle
```

## People and client systems

| Actor | Uses | Through | Source |
|---|---|---|---|
| Framework maintainers / CI | micronaut-build plugins | `io.micronaut.build.shared.settings` in `settings.gradle`, `io.micronaut.build.internal.*` in build scripts | [micronaut-build › Architecture](../micronaut-build/architecture.md) |
| Application developers | Micronaut Gradle plugins | `plugins { id "io.micronaut.application" }`, `io.micronaut.library`, `io.micronaut.platform.catalog`, … | [micronaut-gradle-plugin › Architecture](../micronaut-gradle-plugin/architecture.md) |
| Application developers (Gradle or Maven) | Platform BOM, catalog, parent POM | `platform(...)`, Maven `import`, `versionCatalogs { create("mn") }`, Maven `<parent>` | [micronaut-platform › Architecture](../micronaut-platform/architecture.md) |
| Application developers | Launch API and `mn` CLI | `https://launch.micronaut.io`, `mn create-app` | [micronaut-starter › Architecture](../micronaut-starter/architecture.md) |
| Launch UI (`micronaut-projects/micronaut-starter-ui`) | Launch API | `GET /application-types`, `/create`, `/preview` | [micronaut-starter › Interfaces](../micronaut-starter/interfaces.md) |
| Application developers / generator authors | Compile-time processors | `@Builder`, `@Wither`, `@JsonSchema`, Swagger annotations, custom `TypeElementVisitor`s | [micronaut-sourcegen › Architecture](../micronaut-sourcegen/architecture.md), [micronaut-openapi › Architecture](../micronaut-openapi/architecture.md), [micronaut-json-schema › Architecture](../micronaut-json-schema/architecture.md) |
| Application developers | Test extensions | `@MicronautTest`, `@MockBean`, `@Sql` with JUnit, Spock or Kotest | [micronaut-test › Architecture](../micronaut-test/architecture.md) |
| CI / ops tooling | Configuration validator CLI | `ConfigurationJsonSchemaValidatorCli` writing JSON/HTML reports | [micronaut-json-schema › Interfaces](../micronaut-json-schema/interfaces.md) |

## External systems

| External system | Used by | What flows | Source |
|---|---|---|---|
| Maven Central / Sonatype (`central.sonatype.com`, `ossrh-staging-api.central.sonatype.com`, `repo1.maven.org`) | every part | Dependency resolution; publication of all artifacts; baseline lookup for binary-compatibility checks | [micronaut-build › Interfaces](../micronaut-build/interfaces.md), [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md) |
| Gradle Plugin Portal | micronaut-gradle-plugin | `publishPlugins` on release | [micronaut-gradle-plugin › Development](../micronaut-gradle-plugin/development.md) |
| GitHub API (`api.github.com`) | micronaut-build docs plugin; micronaut-starter (configured client, no production caller) | Release tags for the docs dropdown | [micronaut-build › Interfaces](../micronaut-build/interfaces.md), [micronaut-starter › Interfaces](../micronaut-starter/interfaces.md) |
| Develocity, SonarCloud | micronaut-build plugins (and therefore every repo built with them) | Build scans, remote build cache, Sonar analysis | [micronaut-build › Interfaces](../micronaut-build/interfaces.md) |
| Docker daemon and base images, GraalVM `native-image`, Micronaut AOT CLI, Micronaut Test Resources server | micronaut-gradle-plugin | Image builds, native compilation, AOT optimisation, test resources | [micronaut-gradle-plugin › Architecture](../micronaut-gradle-plugin/architecture.md) |
| Micronaut core and other module repositories | micronaut-platform (imports 72 module BOMs), micronaut-build (adds `micronaut-inject*` etc.), micronaut-json-schema (reads `META-INF/micronaut-configuration-schemas`) | BOMs, artifacts, configuration schemas. These repos are **outside** this system | [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md), [micronaut-json-schema › Interfaces](../micronaut-json-schema/interfaces.md) |
| Micronaut Test Resources, Micronaut AOT, Micronaut OpenRewrite, Micronaut Maven plugin | micronaut-gradle-plugin, micronaut-platform, micronaut-starter | Tool artifacts resolved into user builds; Maven plugin pinned in the parent POM. Not part of this system | [micronaut-gradle-plugin › Interfaces](../micronaut-gradle-plugin/interfaces.md), [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md) |
| `analytics` HTTP service | micronaut-starter (Netty shell) | `POST /analytics/report` per generated ZIP; URL and token from configuration | [micronaut-starter › Interfaces](../micronaut-starter/interfaces.md) |
| ACME / Let's Encrypt | `mn` CLI | ACME account and key commands | [micronaut-starter › Interfaces](../micronaut-starter/interfaces.md) |
| Oracle Database | micronaut-json-schema records pipeline | Dictionary views `USER_DOMAINS`, `USER_DOMAIN_CONSTRAINTS`, `USER_JSON_DUALITY_VIEWS` over JDBC | [micronaut-json-schema › Interfaces](../micronaut-json-schema/interfaces.md) |
| `cdn.jsdelivr.net`, `fonts.googleapis.com` | micronaut-openapi | Swagger UI/Redoc/RapiDoc/Scalar bundles downloaded at build time; some assets loaded by browsers | [micronaut-openapi › Interfaces](../micronaut-openapi/interfaces.md) |
| Renovate | micronaut-platform | Version-bump PRs when a module BOM is released | [micronaut-platform › Flows](../micronaut-platform/flows.md) |
| SDKMAN!, Homebrew, Chocolatey, GitHub releases, Google Cloud Run, AWS Lambda, Azure Functions | micronaut-starter | Distribution of `mn`; hosting of the Launch API | [micronaut-starter › Interfaces](../micronaut-starter/interfaces.md) |

## What crosses the boundary

- **Outbound:** Maven artifacts (Gradle plugins, BOMs, catalogs, libraries, processors), the Micronaut Launch HTTP API, the `mn` binaries, user guides on GitHub Pages, and generated output written into users' builds (`META-INF/swagger/*`, `META-INF/schemas/*.schema.json`, generated Java/Kotlin sources, Docker images).
- **Inbound:** Micronaut module BOMs and core artifacts, third-party Gradle plugins and libraries, container base images, configuration schemas from Micronaut core, and developer input (annotations, `micronaut { }` DSL, Launch options).

Nothing in the system owns a business database. The closest things to "data" are version sets (see [Cross-cutting concerns](cross-cutting.md#version-sets-and-where-they-live)) and files generated into users' builds.

For how the parts relate to each other inside the boundary, see [Containers](containers.md).
