---
title: Architecture
summary: How the 12 Gradle plugin modules are layered on minimal-plugin, which external tools they drive, the design rules behind them, and how directories map to modules.
order: 10
sources:
  - settings.gradle
  - build.gradle
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.internal.build.gradle-plugin.gradle
  - buildSrc/src/main/groovy/io/micronaut/internal/build/plugin/MicronautPluginExtension.java
  - gradle-plugin/src/main/java/io/micronaut/gradle/MicronautApplicationPlugin.java
  - gradle-plugin/src/main/java/io/micronaut/gradle/MicronautLibraryPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautBasePlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautComponentPlugin.java
  - AGENTS.md
---

# Architecture

The repository is a multi-project Gradle build (`settings.gradle`, root project `micronaut-gradle-plugin-parent`) that produces a family of **Gradle plugins** for building Micronaut applications and libraries. There is no deployable service: the "runtime" of this code is a user's Gradle build, where the plugins configure dependencies, compilers, tasks and external tools.

## Context view

```mermaid
flowchart LR
  dev["Micronaut developer<br/>(build.gradle / settings.gradle)"]
  subgraph repo["micronaut-gradle-plugin"]
    plugins["io.micronaut.* Gradle plugins"]
  end
  gradle["Gradle build (user project)"]
  maven["Maven Central / Gradle Plugin Portal"]
  docker["Docker daemon + base images"]
  graal["GraalVM native-image<br/>(native-build-tools)"]
  aot["Micronaut AOT CLI"]
  tr["Micronaut Test Resources server"]
  gen["OpenAPI / JSON Schema generators"]
  dev -->|"applies plugin ids"| gradle
  gradle -->|"loads"| plugins
  plugins -->|"resolves BOM, catalog, tool artifacts"| maven
  plugins -->|"builds / pushes images"| docker
  plugins -->|"configures nativeCompile"| graal
  plugins -->|"forks io.micronaut.aot.cli.Main"| aot
  plugins -->|"starts / stops JVM process"| tr
  plugins -->|"runs in isolated worker classloader"| gen
```

Users are Micronaut application/library authors. The plugins are published to the Gradle Plugin Portal (see [Development](development.md)) and consumed via `plugins { id "io.micronaut.application" }` etc. The full list of ids is in [Interfaces](interfaces.md).

## Container / module view

Each subproject is one published plugin artifact (group `io.micronaut.gradle`, artifact `micronaut-<dir>`, thanks to `useStandardizedProjectNames = true` in `settings.gradle`). All modules depend on `minimal-plugin`, which owns the shared `micronaut { }` extension.

```mermaid
flowchart TD
  minimal["minimal-plugin<br/>io.micronaut.component / minimal.application / minimal.library"]
  docker["docker-plugin<br/>io.micronaut.docker"]
  graalvm["graalvm-plugin<br/>io.micronaut.graalvm"]
  aot["aot-plugin<br/>io.micronaut.aot"]
  crac["crac-plugin<br/>io.micronaut.crac"]
  tr["test-resources-plugin<br/>io.micronaut.test-resources(-consumer)"]
  rewrite["openrewrite-plugin<br/>io.micronaut.openrewrite"]
  gp["gradle-plugin<br/>io.micronaut.application / io.micronaut.library"]
  openapi["openapi-plugin"]
  jsonschema["jsonschema-plugin"]
  cv["configuration-validation-plugin"]
  catalog["platform-catalog-plugin<br/>(settings plugin, standalone)"]
  docker --> minimal
  graalvm --> minimal
  aot --> docker
  aot --> graalvm
  crac --> docker
  tr --> minimal
  tr -.->|"compileOnly"| aot
  rewrite --> minimal
  openapi --> minimal
  jsonschema --> minimal
  cv --> minimal
  gp --> docker
  gp --> graalvm
  gp --> aot
  gp --> tr
  gp --> rewrite
```

Edges are Gradle `api`/`implementation` dependencies from each module's `build.gradle`. `platform-catalog-plugin` depends only on `tomlj` and is applied in `settings.gradle`, not to projects.

| Module | Responsibility | Page |
|---|---|---|
| `minimal-plugin` | `micronaut` extension, BOM import, annotation processors, runtime/test-runtime/serialization dependencies, Kotlin/Groovy/Lombok handling, `run` task tuning | [minimal-plugin](components/minimal-plugin.md) |
| `gradle-plugin` | Umbrella plugins composing minimal + Docker + GraalVM + Eclipse APT (`AptEclipsePlugin`) | this page |
| `docker-plugin` | Layered JVM and native Dockerfiles, `dockerBuild`/`dockerPush`, Lambda ZIP extraction | [Docker and CRaC](components/docker-and-crac.md) |
| `crac-plugin` | CRaC checkpoint image, checkpoint run, final image | [Docker and CRaC](components/docker-and-crac.md) |
| `graalvm-plugin` | Applies native-build-tools, adds `micronaut-graal` processor, native Lambda main class | [GraalVM and AOT](components/graalvm-and-aot.md) |
| `aot-plugin` | Micronaut AOT optimisation tasks, optimized jars/distribution/binary/Docker image | [GraalVM and AOT](components/graalvm-and-aot.md) |
| `test-resources-plugin` | Test Resources server lifecycle and client wiring | [Test Resources](components/test-resources.md) |
| `openapi-plugin`, `jsonschema-plugin`, `configuration-validation-plugin`, `openrewrite-plugin`, `platform-catalog-plugin` | Code generation, config validation, migration recipes, version catalog | [Generator and tooling plugins](components/generator-and-tooling-plugins.md) |
| `functional-tests` | Cross-plugin TestKit suite (not published) | [Development](development.md) |
| `buildSrc` | Convention plugins for this repository's own build | [Development](development.md) |

### How the umbrella plugins compose

`MicronautApplicationPlugin` (`gradle-plugin/src/main/java/io/micronaut/gradle/MicronautApplicationPlugin.java`) only applies other plugins: `MicronautMinimalApplicationPlugin`, `AptEclipsePlugin`, `MicronautDockerPlugin`, `MicronautGraalPlugin`. `MicronautLibraryPlugin` applies `MicronautMinimalLibraryPlugin`, `AptEclipsePlugin`, `MicronautGraalPlugin`. AOT, Test Resources and OpenRewrite are **on the classpath** (declared as `api` in `gradle-plugin/build.gradle`) but are **not applied automatically**; users opt in with `id "io.micronaut.aot"` etc.

## Key design decisions

### A shared base plugin and extension
`MicronautBasePlugin` creates the `micronaut` extension (`MicronautExtension`), the `micronautSourceSetConfigurer` registry and the non-resolvable `micronautBoms` configuration. Every feature plugin applies it first and then hangs its own nested extension under `micronaut` (`micronaut.docker`, `micronaut.aot`, `micronaut.testResources`, `micronaut.openapi`, `micronaut.crac`, …). This lets feature plugins be applied in any order and without the full component plugin.

### Reactive composition instead of hard dependencies
Plugins react to each other with `pluginManager.withPlugin(...)` / `plugins.withType(...)` rather than applying each other. Examples: Docker creates native tasks only `withId("io.micronaut.graalvm")`; AOT registers Docker images only `withType(MicronautDockerPlugin)`; Test Resources configures AOT/GraalVM only when those plugins appear; CRaC does nothing until `io.micronaut.docker` is applied. `AGENTS.md` states the rule: compose behaviour through existing extension and plugin hooks; do not duplicate logic in the high-level plugins.

### Lazy, configuration-cache friendly configuration
Dependencies are added with `addAllLater`/`addLater` providers (`AutomaticDependency.applyTo`, `PluginsHelper.maybeAddMicronautPlatformBom`), so versions and runtime choices made later in the build script take effect. `AGENTS.md` forbids network calls, Docker access or native-image execution at configuration time. Some legacy code still uses `afterEvaluate` (runtime resolution, Docker build strategy, Lombok reordering).

### Optional third-party plugins are `compileOnly`
Kotlin, KSP, Shadow, OpenRewrite and native-build-tools types are compiled against (`libs.bundles.optionalPlugins`, `libs.shadowPlugin`) but only touched when the user applied those plugins. Shadow v9 binary changes are handled reflectively (`ShadowPluginSupport.mergeServiceFiles`); the legacy `com.github.johnrengelman.shadow` id fails the build unless `com.gradleup.shadow` is also applied.

### Tools run out of process or in isolated classloaders
Generators and analyzers are not bundled into the plugin classpath. AOT runs through `ExecOperations.javaexec` with main class `io.micronaut.aot.cli.Main` (`AbstractMicronautAotCliTask`); the Test Resources server is a forked JVM; OpenAPI and JSON Schema generators run via `WorkerExecutor.classLoaderIsolation` against a resolved `openApiGeneratorClasspath` / `jsonSchemaGeneratorClasspath`. This keeps tool versions user-configurable (`micronaut.aot.version`, `micronaut.openapi.version`, …).

### Default tool versions are baked in at build time
`minimal-plugin/build.gradle` generates `io.micronaut.gradle.DefaultVersions` (task `writeDefaultVersions`) from `gradle/libs.versions.toml` (test-resources, openapi, jsonschema, oraclelinux, amazonlinux). `aot-plugin` fills `%MICRONAUT_AOT_VERSION%` in `aot-plugin/src/templates/java/io/micronaut/gradle/aot/Versions.java` through the `processed-sources` convention.

## Directory layout

| Path | Contents |
|---|---|
| `<module>/build.gradle` | Plugin id registration via `micronautPlugins { register(...) }` (ids become `io.micronaut.<alias>`, see `MicronautPluginExtension.register`) |
| `<module>/src/main/java/io/micronaut/gradle/...` | Plugin, extension and task classes |
| `<module>/src/test/groovy` | Spock + TestKit tests per module |
| `minimal-plugin/src/testFixtures` | `AbstractGradleBuildSpec` shared TestKit base used by all modules |
| `functional-tests/` | Cross-plugin TestKit suite |
| `samples/` | Sample builds copied into TestKit tests and used by the guide |
| `src/docs/asciidoc/index.adoc` | User guide (single AsciiDoc file) |
| `buildSrc/` | Internal convention plugins (`io.micronaut.internal.build.*`) |
| `crac-plugin/src/main/resources` | `checkpoint.sh`, `run.sh`, `warmup.sh` copied into CRaC images |
| `.github/workflows/` | CI, GraalVM CI, release, snapshot and Central sync workflows |
