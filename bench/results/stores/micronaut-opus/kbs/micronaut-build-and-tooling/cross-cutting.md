---
title: Cross-cutting concerns
summary: Conventions shared by all eight repos - micronaut-build shared settings versions, project naming, catalogs, publishing and CI, quality gates, compile-time design rules, version snapshot and skew.
order: 50
sources:
  - micronaut-build/architecture.md
  - micronaut-build/interfaces.md
  - micronaut-build/components/settings-plugins.md
  - micronaut-gradle-plugin/architecture.md
  - micronaut-gradle-plugin/development.md
  - micronaut-platform/architecture.md
  - micronaut-platform/interfaces.md
  - micronaut-platform/flows.md
  - micronaut-starter/architecture.md
  - micronaut-starter/development.md
  - micronaut-sourcegen/architecture.md
  - micronaut-sourcegen/development.md
  - micronaut-test/index.md
  - micronaut-test/development.md
  - micronaut-openapi/architecture.md
  - micronaut-openapi/development.md
  - micronaut-json-schema/architecture.md
  - micronaut-json-schema/development.md
---

# Cross-cutting concerns

The eight repositories share a lot of build plumbing, mostly because seven of them apply micronaut-build's settings plugin and several sync their CI files from the same template. This page collects those shared conventions so that the per-repo pages don't have to.

## Shared build entry point: `io.micronaut.build.shared.settings`

Every repository except micronaut-build itself applies micronaut-build's settings plugin. They pin different versions:

| Repository | `io.micronaut.build.shared.settings` | Further micronaut-build plugins applied | Source |
|---|---|---|---|
| micronaut-platform | 8.2.3 | `internal.bom`, `internal.parent`, `internal.publishing` 8.0.1 (in `buildSrc`) | [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md) |
| micronaut-openapi | 8.1.5 | `internal.binary-compatibility-check`; local `io.micronaut.build.internal.openapi-*` conventions | [micronaut-openapi › Development](../micronaut-openapi/development.md) |
| micronaut-json-schema | 8.1.5 | `internal.parent`, `internal.module`, `internal.python` | [micronaut-json-schema › Development](../micronaut-json-schema/development.md) |
| micronaut-test | 8.1.2 | `internal.parent`, `internal.module`, `internal.bom`, `internal.python` | [micronaut-test › Development](../micronaut-test/development.md) |
| micronaut-sourcegen | 8.1.2 | `internal.module`, `internal.common` | [micronaut-sourcegen › Development](../micronaut-sourcegen/development.md) |
| micronaut-gradle-plugin | 8.0.0 | none; own `io.micronaut.internal.build.*` conventions publish to the Gradle Plugin Portal | [micronaut-gradle-plugin › Development](../micronaut-gradle-plugin/development.md) |
| micronaut-starter | 8.0.0-M18 | own `io.micronaut.internal.starter.*` conventions; `published-module` uses "the Micronaut build plugin" for Maven publishing | [micronaut-starter › Development](../micronaut-starter/development.md) |

The settings plugin loads in the settings classloader, parses `gradle/*.versions.toml` itself, imports Micronaut catalogs, sets version and group, renames projects and configures Develocity ([micronaut-build › Architecture](../micronaut-build/architecture.md)). Local convention plugins named `io.micronaut.build.internal.<repo>-*` (for example `sourcegen-module`, `json-schema-module`, `micronaut-test-module`, `openapi-module`) live in each repo's `buildSrc` and wrap the shared ones. They are **not** published by micronaut-build.

## Project naming and coordinates

- `useStandardizedProjectNames = true` turns directory `x` into project and artifact `micronaut-x`. This is stated for micronaut-gradle-plugin, micronaut-platform, micronaut-test, micronaut-openapi and micronaut-json-schema, and for micronaut-sourcegen it is implied by its artifact names ([micronaut-sourcegen › Interfaces](../micronaut-sourcegen/interfaces.md)).
- Maven groups follow `io.micronaut.<area>`: `io.micronaut.build.internal`, `io.micronaut.gradle`, `io.micronaut.platform`, `io.micronaut.starter`, `io.micronaut.sourcegen`, `io.micronaut.test`, `io.micronaut.openapi`, `io.micronaut.jsonschema`.
- Version and group come from `gradle.properties` (`projectVersion`, `projectGroup`), which micronaut-build reads ([micronaut-build › Interfaces](../micronaut-build/interfaces.md)).

## Version catalogs

| Catalog name | Created by | From | Used in |
|---|---|---|---|
| `mn` (framework repos) | micronaut-build `importMicronautCatalog()` | `io.micronaut:micronaut-core-bom` | Framework repos built with micronaut-build ([micronaut-build › Settings plugins](../micronaut-build/components/settings-plugins.md)) |
| `mnTest`, `mnLogging` | micronaut-build, automatically after `mn` | `micronaut-test-bom`, `micronaut-logging-bom` | Same |
| `mn<Name>` (e.g. `mnSecurity`, `mnSerde`, `mnSourcegen`) | micronaut-build `importMicronautCatalog(alias)` | A module BOM | micronaut-openapi, micronaut-json-schema (imports sourcegen, test-resources, …) |
| `mn` (application builds) | micronaut-gradle-plugin `io.micronaut.platform.catalog` | `io.micronaut.platform:micronaut-platform` | Application builds ([micronaut-gradle-plugin › Generator and tooling plugins](../micronaut-gradle-plugin/components/generator-and-tooling-plugins.md)) |
| `templateLibs` | micronaut-starter `buildSrc` | `gradle/templates.versions.toml` | Versions written into generated projects ([micronaut-starter › Development](../micronaut-starter/development.md)) |

The name `mn` means two things. In framework repos it is the **core** BOM catalog. In application builds it is the **platform** catalog. micronaut-build refuses to import the platform into a module build, which prevents a cycle, because the platform imports those modules' BOMs.

## Version sets and where they live

Nothing in this system owns a runtime database. The data that matters is *which versions go together*, and it has several homes:

| Version set | Owner | Propagates to | Source |
|---|---|---|---|
| Platform version set (`managed-*`, `boms-*`, `parent-*` in `gradle/libs.versions.toml`) | micronaut-platform | `micronaut-platform` BOM/catalog and `micronaut-parent` on Maven Central; then application builds via micronaut-gradle-plugin or Maven | [micronaut-platform › Architecture](../micronaut-platform/architecture.md) |
| Each library's own BOM | each library repo | Imported by the platform | [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md) |
| Generated-project versions (`templates.versions.toml` → `StarterCoordinates`) | micronaut-starter | Build files of every generated project | [micronaut-starter › starter-core](../micronaut-starter/components/starter-core.md) |
| Default tool versions (`DefaultVersions` classes) | micronaut-gradle-plugin, micronaut-build | User builds that do not override `micronaut.<tool>.version` / catalog entries | [micronaut-gradle-plugin › Architecture](../micronaut-gradle-plugin/architecture.md), [micronaut-build › Architecture](../micronaut-build/architecture.md) |

### Versions at this snapshot

| Repository | Own version | Notable pinned versions | Source |
|---|---|---|---|
| micronaut-platform | 5.2.10 | micronaut-core 5.2.30; `micronaut-test-bom` 5.2.0, `micronaut-openapi-bom` 7.3.2, `micronaut-json-schema-bom` 2.3.1, `micronaut-sourcegen-bom` 2.2.4; Spock 2.4-groovy-5.0; JUnit BOM 6.1.3 | [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md) |
| micronaut-gradle-plugin | 5.1.0 | — | [micronaut-gradle-plugin › index](../micronaut-gradle-plugin/index.md) |
| micronaut-starter | 5.2.8 | `micronautVersion=5.2.8` (platform), core 5.2.25, Spock 2.4-groovy-5.0 | [micronaut-starter › Development](../micronaut-starter/development.md) |
| micronaut-test | 5.2.0 | JUnit 6.1.3, Spock 2.4-groovy-5.0, Kotest 6.2.5 | [micronaut-test › Interfaces](../micronaut-test/interfaces.md) |
| micronaut-openapi | 7.3.2 | — | [micronaut-openapi › index](../micronaut-openapi/index.md) |
| micronaut-json-schema | 2.4.0 | Micronaut core 5.2.23, sourcegen 2.2.4 | [micronaut-json-schema › Development](../micronaut-json-schema/development.md) |
| micronaut-sourcegen | 2.2.4 | — | [micronaut-sourcegen › index](../micronaut-sourcegen/index.md) |

Observed skew: the platform pins `micronaut-json-schema-bom` 2.3.1 while the json-schema repo is at 2.4.0, and micronaut-starter builds against platform 5.2.8 while the platform repo is at 5.2.10. The test, openapi and sourcegen BOM versions in the platform match their repos. The sources were captured at slightly different times, so these differences may just reflect when each snapshot was taken.

## Publishing and release

| Concern | Convention | Exceptions | Source |
|---|---|---|---|
| Target repository | Maven Central via Sonatype | micronaut-gradle-plugin publishes to the Gradle Plugin Portal (`publishPlugins`) and syncs to Central manually; micronaut-starter additionally ships `mn` via GitHub releases, SDKMAN!, Homebrew, Chocolatey and deploys Launch to Cloud Run / Lambda / Azure | [micronaut-build › Publishing and binary compatibility](../micronaut-build/components/publishing-and-compat.md), [micronaut-gradle-plugin › Development](../micronaut-gradle-plugin/development.md), [micronaut-starter › Interfaces](../micronaut-starter/interfaces.md) |
| Mechanisms | `publishToMavenCentral` (Central Publisher API bundle, from micronaut-build `parent-publishing`) and `publishToSonatype closeAndReleaseSonatypeStagingRepository` (Nexus staging, often in a manual `central-sync.yml`) | — | [micronaut-build › Flows](../micronaut-build/flows.md), [micronaut-platform › Flows](../micronaut-platform/flows.md) |
| Trigger | GitHub release event; `pre-release` / `post-release` actions from `micronaut-projects/github-actions` set versions | — | [micronaut-build › Interfaces](../micronaut-build/interfaces.md), [micronaut-platform › Flows](../micronaut-platform/flows.md) |
| Signing and credentials (names only) | `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_KEY_ID`, `GPG_PASSWORD`, `GPG_FILE`, `GRADLE_ENTERPRISE_ACCESS_KEY`, `SONAR_TOKEN`, `GH_TOKEN` | Plugin Portal keys `GRADLE_PUBLISH_KEY` / `GRADLE_PUBLISH_SECRET` (gradle plugin) | [micronaut-build › Interfaces](../micronaut-build/interfaces.md), [micronaut-gradle-plugin › Development](../micronaut-gradle-plugin/development.md) |
| Vulnerability audit | `.github/scripts/vulnerability-audit.sh`; advisory for `-M`/`-RC` tags | Stated for platform and gradle plugin releases and openapi PRs | [micronaut-platform › Flows](../micronaut-platform/flows.md), [micronaut-gradle-plugin › Development](../micronaut-gradle-plugin/development.md), [micronaut-openapi › Development](../micronaut-openapi/development.md) |
| Documentation | AsciiDoc guide built by `./gradlew docs`, published to GitHub Pages | micronaut-build's `docs` plugin is the engine for framework repos | [micronaut-build › Documentation plugin](../micronaut-build/components/docs.md) |

## CI template

Workflow files, `MAINTAINING.md`, checkstyle config and similar files carry "Do not edit this file directly" headers and are synced from `micronaut-projects/micronaut-project-template`. The platform, openapi and gradle-plugin pages state this ([micronaut-platform › Architecture](../micronaut-platform/architecture.md), [micronaut-openapi › Development](../micronaut-openapi/development.md), [micronaut-gradle-plugin › Development](../micronaut-gradle-plugin/development.md)). The other pages do not say whether the same applies there.

## Build services and observability

| Service | Configured by | Notes |
|---|---|---|
| Develocity build scans and remote cache | micronaut-build `io.micronaut.build.internal.develocity` (via shared settings) | micronaut-build names `develocity.micronaut.io`; the platform and starter pages name `ge.micronaut.io`. The sources do not say whether these are the same server ([micronaut-build › Interfaces](../micronaut-build/interfaces.md), [micronaut-platform › Interfaces](../micronaut-platform/interfaces.md), [micronaut-starter › Development](../micronaut-starter/development.md)) |
| SonarCloud | micronaut-build `quality-reporting` (`sonar.host.url=sonarcloud.io`, org `micronaut-projects`), enabled by `SONAR_TOKEN` | Used in CI of platform, openapi, gradle plugin |
| Snapshot repository | micronaut-build: `central.sonatype.com/repository/maven-snapshots/` | micronaut-gradle-plugin's catalog plugin adds `https://s01.oss.sonatype.org/content/repositories/snapshots/` for `-SNAPSHOT` platform versions, a different host ([micronaut-gradle-plugin › Interfaces](../micronaut-gradle-plugin/interfaces.md)) |

There is no runtime authentication or observability concern across parts. The only deployed service, Launch, handles CORS, analytics tokens and GCP identity tokens itself ([micronaut-starter › Interfaces](../micronaut-starter/interfaces.md)).

## Quality gates

| Gate | Provided by | Notable local use |
|---|---|---|
| Binary compatibility (japicmp against the previous release, `findBaseline` via `repo1.maven.org`) | micronaut-build `binary-compatibility-check` | Off for newer sourcegen modules; openapi records accepted breaks in `config/accepted-api-changes.json` |
| Catalog compatibility (`checkVersionCatalogCompatibility`) | micronaut-build BOM plugin | Platform's accepted regressions plus migration-impact TSV |
| Checkstyle, Spotless license headers, Jacoco | micronaut-build `quality-checks`, `quality-reporting` | Checkstyle disabled in the gradle plugin's own conventions |
| NullAway / Error Prone | micronaut-build `nullaway` | ERROR level in micronaut-sourcegen |

Sources: [micronaut-build › Publishing and binary compatibility](../micronaut-build/components/publishing-and-compat.md), [micronaut-sourcegen › Architecture](../micronaut-sourcegen/architecture.md), [micronaut-openapi › Development](../micronaut-openapi/development.md), [micronaut-gradle-plugin › Development](../micronaut-gradle-plugin/development.md).

## Shared design rules

- **Do work at compile or build time, not at run time.** The OpenAPI spec and JSON schemas are generated during compilation. Sourcegen writes code inside the compiler. The starter compiles dependency versions in so it needs no network and suits native images ([micronaut-openapi › Architecture](../micronaut-openapi/architecture.md), [micronaut-json-schema › Architecture](../micronaut-json-schema/architecture.md), [micronaut-starter › Architecture](../micronaut-starter/architecture.md)).
- **No network during Gradle configuration.** micronaut-build and micronaut-gradle-plugin both make this a contributor rule. Network and tool work happens in tasks and build services ([micronaut-build › Architecture](../micronaut-build/architecture.md), [micronaut-gradle-plugin › Architecture](../micronaut-gradle-plugin/architecture.md)).
- **Tools run at user-chosen versions in isolation.** The Gradle plugin resolves OpenAPI, JSON Schema, AOT and configuration-validator artifacts at configurable versions and runs them in isolated classloaders or forked JVMs ([micronaut-gradle-plugin › Architecture](../micronaut-gradle-plugin/architecture.md)).
- **Optional integrations are `compileOnly` and guarded.** micronaut-test (`@Requires(classes=…)`), micronaut-json-schema (management endpoints), micronaut-sourcegen (`micronaut-core-processor` off the runtime classpath) and micronaut-gradle-plugin (Kotlin/KSP/Shadow) all follow this pattern.
- **Language breadth including Python.** micronaut-build ships `io.micronaut.build.internal.python` (Pyronaut). micronaut-test, micronaut-openapi and micronaut-json-schema have Python test suites or examples, and micronaut-starter offers Python with the `PYRONAUT` build tool and `PYTEST` ([micronaut-build › Glossary](../micronaut-build/glossary.md), [micronaut-starter › starter-core](../micronaut-starter/components/starter-core.md)).
- **Java 25 toolchains.** CI builds on Java/GraalVM 25 across the repos. micronaut-sourcegen still emits Java 17 bytecode ([micronaut-sourcegen › Architecture](../micronaut-sourcegen/architecture.md)).
